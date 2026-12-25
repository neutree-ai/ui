import { compareVersions } from "compare-versions";
import type {
  AcceleratorCapabilities,
  Cluster,
  FeatureCompatibility,
} from "@/domains/cluster/types";
import {
  compareDevicesByOrderThenUuid,
  gpuSchedulingState,
} from "@/foundation/accelerator/device-resource-utils";
import type { DeviceResource } from "@/foundation/types/resource-types";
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

function nodePolicy(cluster: Cluster, name: string) {
  return cluster.spec.nodes?.find((node) => node.name === name);
}

export function cordonSelection(cluster: Cluster, name: string) {
  return nodePolicy(cluster, name)?.cordon_devices ?? [];
}

export function nodeScheduling(cluster: Cluster, name: string) {
  const requested = nodePolicy(cluster, name)?.disable === true;
  const info = cluster.status?.resource_info;
  const node = info?.node_resources?.[name];
  const editable =
    isKubernetesCluster(cluster) &&
    (requested || node?.unschedulable === false);
  return {
    requested,
    editable,
    state: gpuSchedulingState(
      node?.unschedulable == null ? undefined : !node.unschedulable,
      requested,
    ),
    excluded: requested || node?.unschedulable === true,
  };
}

export function lastSchedulingNode(cluster: Cluster, name: string) {
  return !Object.entries(
    cluster.status?.resource_info?.node_resources ?? {},
  ).some(
    ([other, node]) =>
      other !== name &&
      node.ready !== false &&
      node.unschedulable === false &&
      !nodePolicy(cluster, other)?.disable,
  );
}

export function missingCordonNodes(cluster: Cluster) {
  const inventory = cluster.status?.resource_info?.node_resources;
  return (cluster.spec.nodes ?? [])
    .filter(
      (node) =>
        node.cordon_devices?.length && !inventory?.[node.name]?.devices?.length,
    )
    .map((node) => node.name);
}

export function blockedCount(devices: DeviceResource[], product: string) {
  return devices.filter(
    (device) => device.product === product && device.usable === false,
  ).length;
}

export function deviceCordon(
  device: DeviceResource,
  requested: string[],
  choices: string[],
) {
  const selected = requested.includes(device.uuid);
  return {
    state: gpuSchedulingState(device.usable, selected),
    restore: selected,
    editable: choices.includes(device.uuid),
  };
}

export function selectionChanged(
  before: Cluster,
  latest: Cluster,
  name: string,
) {
  const original = cordonSelection(before, name);
  const current = cordonSelection(latest, name);
  return (
    (nodePolicy(before, name)?.disable === true) !==
      (nodePolicy(latest, name)?.disable === true) ||
    original.length !== current.length ||
    original.some((uuid) => !current.includes(uuid))
  );
}

export function nodeDeviceCordons(
  cluster: Cluster,
  name: string,
  capabilities?: AcceleratorCapabilities,
) {
  const selected = cordonSelection(cluster, name);
  const node = cluster.status?.resource_info?.node_resources?.[name];
  const types = Object.keys(node?.allocatable?.accelerator_groups ?? {});
  const rule =
    types.length === 1 ? capabilities?.[types[0]]?.device_cordon : undefined;
  const state = cordonAvailability(cluster, rule);
  const choices = new Set<string>();
  let showCordon = selected.length > 0;
  for (const device of node?.devices ?? []) {
    if (state === "enabled" || device.usable != null) showCordon = true;
    if (state === "enabled" && device.usable === true) choices.add(device.uuid);
  }
  for (const uuid of selected) choices.add(uuid);
  const notice =
    state === "hidden" || state === "enabled"
      ? undefined
      : ({ state, version: rule?.min_cluster_version } as const);
  return { choices: [...choices], showCordon, notice };
}

export function cordonRows(cluster: Cluster, name: string) {
  const devices =
    cluster.status?.resource_info?.node_resources?.[name]?.devices ?? [];
  const missing = new Set(cordonSelection(cluster, name));
  const rows = [...devices]
    .sort(compareDevicesByOrderThenUuid)
    .map((device, index) => {
      const requested = missing.delete(device.uuid);
      return {
        uuid: device.uuid,
        gpu: observedGpuFromDevice(name, device, index),
        state: gpuSchedulingState(device.usable, requested),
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
  name: string,
  selected: string[] | boolean,
) {
  const spec = structuredClone(cluster.spec);
  const existing = nodePolicy(cluster, name);
  const disable = typeof selected === "boolean" ? selected : existing?.disable;
  const devices =
    typeof selected === "boolean"
      ? (existing?.cordon_devices ?? [])
      : [...selected].sort();
  spec.nodes = (spec.nodes ?? []).filter((node) => node.name !== name);
  if (disable || devices.length || Object.keys(existing?.labels ?? {}).length)
    spec.nodes.push({
      name,
      ...(existing?.labels && { labels: existing.labels, uid: existing.uid }),
      ...(disable ? { disable } : {}),
      cordon_devices: devices,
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
