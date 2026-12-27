import { compareVersions } from "compare-versions";
import type { Cluster } from "@/domains/cluster/types";
import {
  compareDevicesByOrderThenUuid,
  getNodeSpec,
  gpuSchedulingState,
} from "@/foundation/accelerator/device-resource-utils";
import type { DeviceResource } from "@/foundation/types/resource-types";
import type {
  AcceleratorCapabilities,
  FeatureCompatibility,
} from "@/foundation/types/system-types";
import { isKubernetesCluster } from "./cluster-type";
import { observedGpuFromDevice } from "./observed-gpu";

export function cordonAvailability(
  cluster: Cluster,
  rule?: FeatureCompatibility,
) {
  if (!rule?.cluster_types.includes(cluster.spec.type)) return "hidden";
  try {
    const version = cluster.status?.version?.trim() ?? "";
    if (compareVersions(version, rule.min_cluster_version) < 0)
      return "upgrade";
  } catch {
    return "unknown";
  }
  if (
    rule.requires_virtualization &&
    !cluster.spec.accelerator_virtualization?.enabled
  )
    return "disabled";
  return "enabled";
}

export function cordonSelection(cluster: Cluster, nodeName: string) {
  return getNodeSpec(cluster.spec.nodes, nodeName)?.cordon_devices ?? [];
}

export function nodeScheduling(cluster: Cluster, nodeName: string) {
  const desiredUnschedulable =
    getNodeSpec(cluster.spec.nodes, nodeName)?.disable === true;
  const nodeResource =
    cluster.status?.resource_info?.node_resources?.[nodeName];
  const editable =
    isKubernetesCluster(cluster) &&
    (desiredUnschedulable ||
      (nodeResource != null && !nodeResource.unschedulable));
  return {
    desiredUnschedulable,
    editable,
    state: nodeResource
      ? gpuSchedulingState(nodeResource.unschedulable, desiredUnschedulable)
      : ("unknown" as const),
    unschedulable: desiredUnschedulable || nodeResource?.unschedulable === true,
  };
}

export function lastSchedulingNode(cluster: Cluster, nodeName: string) {
  return !Object.entries(
    cluster.status?.resource_info?.node_resources ?? {},
  ).some(
    ([otherNodeName, nodeResource]) =>
      otherNodeName !== nodeName &&
      nodeResource.ready !== false &&
      !nodeResource.unschedulable &&
      !getNodeSpec(cluster.spec.nodes, otherNodeName)?.disable,
  );
}

export function missingCordonNodes(cluster: Cluster) {
  const nodeResources = cluster.status?.resource_info?.node_resources;
  return (cluster.spec.nodes ?? [])
    .filter(
      (nodeSpec) =>
        nodeSpec.cordon_devices?.length &&
        !nodeResources?.[nodeSpec.name]?.devices?.length,
    )
    .map((nodeSpec) => nodeSpec.name);
}

export function cordonedDeviceCount(
  devices: DeviceResource[],
  product: string,
) {
  return devices.filter(
    (device) => device.product === product && device.unschedulable === true,
  ).length;
}

export function deviceCordon(
  device: DeviceResource,
  cordonedDeviceIDs: string[],
  choices: string[],
) {
  const desiredUnschedulable = cordonedDeviceIDs.includes(device.uuid);
  return {
    state: gpuSchedulingState(device.unschedulable, desiredUnschedulable),
    restore: desiredUnschedulable,
    editable: choices.includes(device.uuid),
  };
}

export function selectionChanged(
  before: Cluster,
  latest: Cluster,
  nodeName: string,
) {
  const original = cordonSelection(before, nodeName);
  const current = cordonSelection(latest, nodeName);
  return (
    (getNodeSpec(before.spec.nodes, nodeName)?.disable === true) !==
      (getNodeSpec(latest.spec.nodes, nodeName)?.disable === true) ||
    original.length !== current.length ||
    original.some((uuid) => !current.includes(uuid))
  );
}

export function nodeDeviceCordons(
  cluster: Cluster,
  nodeName: string,
  capabilities?: AcceleratorCapabilities,
) {
  const cordonedDeviceIDs = cordonSelection(cluster, nodeName);
  const nodeResource =
    cluster.status?.resource_info?.node_resources?.[nodeName];
  const types = Object.keys(
    nodeResource?.allocatable?.accelerator_groups ?? {},
  );
  const rule =
    types.length === 1 ? capabilities?.[types[0]]?.device_cordon : undefined;
  const state = cordonAvailability(cluster, rule);
  const choices = new Set<string>();
  let showCordon = cordonedDeviceIDs.length > 0;
  for (const device of nodeResource?.devices ?? []) {
    if (state === "enabled" || device.unschedulable != null) showCordon = true;
    if (state === "enabled" && device.unschedulable === false)
      choices.add(device.uuid);
  }
  for (const uuid of cordonedDeviceIDs) choices.add(uuid);
  const notice =
    state === "hidden" || state === "enabled"
      ? undefined
      : ({ state, version: rule?.min_cluster_version } as const);
  return { choices: [...choices], showCordon, notice };
}

export function cordonRows(cluster: Cluster, nodeName: string) {
  const devices =
    cluster.status?.resource_info?.node_resources?.[nodeName]?.devices ?? [];
  const missing = new Set(cordonSelection(cluster, nodeName));
  const rows = [...devices]
    .sort(compareDevicesByOrderThenUuid)
    .map((device, index) => {
      const desiredUnschedulable = missing.delete(device.uuid);
      return {
        uuid: device.uuid,
        gpu: observedGpuFromDevice(nodeName, device, index),
        state: gpuSchedulingState(device.unschedulable, desiredUnschedulable),
      };
    });
  return [
    ...rows,
    ...Array.from(missing, (uuid) => ({
      uuid,
      gpu: null,
      state: "unknown" as const,
    })),
  ];
}

export function cordonUpdate(
  cluster: Cluster,
  nodeName: string,
  desiredCordons: string[] | boolean,
) {
  const spec = structuredClone(cluster.spec);
  const existing = getNodeSpec(cluster.spec.nodes, nodeName);
  const disable =
    typeof desiredCordons === "boolean" ? desiredCordons : existing?.disable;
  const cordonedDeviceIDs =
    typeof desiredCordons === "boolean"
      ? (existing?.cordon_devices ?? [])
      : [...desiredCordons].sort();
  spec.nodes = (spec.nodes ?? []).filter(
    (nodeSpec) => nodeSpec.name !== nodeName,
  );
  if (disable || cordonedDeviceIDs.length)
    spec.nodes.push({
      name: nodeName,
      ...(disable ? { disable } : {}),
      cordon_devices: cordonedDeviceIDs,
    });
  const config = spec.config.kubernetes_config;
  if (config && !config.kubeconfig) delete config.kubeconfig;
  const filters = new URLSearchParams({
    id: `eq.${cluster.id}`,
    "metadata->>workspace": `eq.${cluster.metadata.workspace}`,
    "metadata->>update_timestamp": `eq.${cluster.metadata.update_timestamp}`,
  });
  return { url: `/clusters?${filters}`, values: { spec } };
}
