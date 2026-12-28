import { compareVersions } from "compare-versions";
import type { Cluster } from "@/domains/cluster/types";
import {
  compareDevicesByOrderThenUuid,
  getNodeSpec,
  getSchedulingState,
} from "@/foundation/accelerator/device-resource-utils";
import type { DeviceResource } from "@/foundation/types/resource-types";
import type {
  AcceleratorCapabilities,
  FeatureCompatibility,
} from "@/foundation/types/system-types";
import { isKubernetesCluster } from "./cluster-type";
import { observedGpuFromDevice } from "./observed-gpu";

export const nodeSchedulingActions = {
  disable: {
    label: "clusters.cordon.disableNode",
    impact: "clusters.cordon.nodeImpact",
    success: "clusters.cordon.nodeSaved",
  },
  withdraw: {
    label: "clusters.cordon.cancelNode",
    impact: "clusters.cordon.cancelNodeImpact",
    success: "clusters.cordon.nodeRequestWithdrawn",
  },
  resume: {
    label: "clusters.cordon.resumeNode",
    impact: "clusters.cordon.restoreNodeImpact",
    success: "clusters.cordon.nodeSaved",
  },
} as const;

type NodeSchedulingAction = keyof typeof nodeSchedulingActions;

export type SchedulingChange =
  | { kind: "node"; action: NodeSchedulingAction }
  | { kind: "device"; deviceID: string; disable: boolean }
  | { kind: "devices"; cordonedDeviceIDs: string[] };

export function getSchedulingAction(change: SchedulingChange) {
  if (change.kind === "node") return nodeSchedulingActions[change.action];
  if (change.kind === "devices") {
    return {
      label: "clusters.cordon.manage",
      impact: "clusters.cordon.manageImpact",
      success: "clusters.cordon.saved",
    };
  }
  return {
    label: change.disable ? "clusters.cordon.block" : "clusters.cordon.resume",
    impact: change.disable
      ? "clusters.cordon.impact"
      : "clusters.cordon.restoreImpact",
    success: "clusters.cordon.saved",
  };
}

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
  // A pending request can be withdrawn even if the node has left the cluster.
  // Only a node that actually stopped accepting workloads needs to resume.
  let action: NodeSchedulingAction | undefined;
  if (isKubernetesCluster(cluster)) {
    if (desiredUnschedulable)
      action = nodeResource?.unschedulable ? "resume" : "withdraw";
    else if (nodeResource && !nodeResource.unschedulable) action = "disable";
  }
  return {
    action,
    state: nodeResource
      ? getSchedulingState(nodeResource.unschedulable, desiredUnschedulable)
      : ("unknown" as const),
    excludedFromPlacement:
      desiredUnschedulable || nodeResource?.unschedulable === true,
  };
}

export function isLastSchedulableNode(cluster: Cluster, nodeName: string) {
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
  editableDeviceIDs: string[],
) {
  const desiredUnschedulable = cordonedDeviceIDs.includes(device.uuid);
  return {
    state: getSchedulingState(device.unschedulable, desiredUnschedulable),
    desiredUnschedulable,
    editable: editableDeviceIDs.includes(device.uuid),
  };
}

export function hasSchedulingConfigChanged(
  before: Cluster,
  latest: Cluster,
  nodeName: string,
  change: SchedulingChange,
) {
  // Compare only the policy the user edited. A bulk edit replaces the whole
  // device list, while a single-device edit can keep concurrent changes to other GPUs.
  if (change.kind === "node")
    return (
      (getNodeSpec(before.spec.nodes, nodeName)?.disable === true) !==
      (getNodeSpec(latest.spec.nodes, nodeName)?.disable === true)
    );
  const original = cordonSelection(before, nodeName);
  const current = cordonSelection(latest, nodeName);
  if (change.kind === "device")
    return (
      original.includes(change.deviceID) !== current.includes(change.deviceID)
    );
  return (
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
  // Existing restrictions must remain removable even after a GPU disappears
  // or its plugin stops reporting a scheduling state.
  const editableDeviceIDs = new Set(cordonedDeviceIDs);
  let showCordon = cordonedDeviceIDs.length > 0;
  for (const device of nodeResource?.devices ?? []) {
    if (state === "enabled" || device.unschedulable != null) showCordon = true;
    if (state === "enabled" && device.unschedulable === false)
      editableDeviceIDs.add(device.uuid);
  }
  const notice =
    state === "hidden" || state === "enabled"
      ? undefined
      : ({ state, version: rule?.min_cluster_version } as const);
  return { editableDeviceIDs: [...editableDeviceIDs], showCordon, notice };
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
        state: getSchedulingState(device.unschedulable, desiredUnschedulable),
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

export function buildSchedulingPatch(
  cluster: Cluster,
  nodeName: string,
  change: SchedulingChange,
) {
  const spec = structuredClone(cluster.spec);
  const existing = getNodeSpec(cluster.spec.nodes, nodeName);
  const disable =
    change.kind === "node" ? change.action === "disable" : existing?.disable;
  let cordonedDeviceIDs = existing?.cordon_devices ?? [];
  if (change.kind === "device") {
    const updated = new Set(cordonedDeviceIDs);
    if (change.disable) updated.add(change.deviceID);
    else updated.delete(change.deviceID);
    cordonedDeviceIDs = [...updated].sort();
  } else if (change.kind === "devices") {
    cordonedDeviceIDs = [...change.cordonedDeviceIDs].sort();
  }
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
