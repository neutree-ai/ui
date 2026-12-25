import { compareVersions } from "compare-versions";
import type { Cluster } from "@/domains/cluster/types";
import {
  compareDevicesByOrderThenUuid,
  gpuSchedulingState,
} from "@/foundation/accelerator/device-resource-utils";
import type {
  DeviceResource,
  NodeResourceStatus,
} from "@/foundation/types/resource-types";
import { isKubernetesCluster } from "./cluster-type";
import { observedGpuFromDevice } from "./observed-gpu";

export function cordonAvailability(cluster: Cluster) {
  if (!isKubernetesCluster(cluster)) return "hidden";
  try {
    if (compareVersions(cluster.status?.version ?? "", "v1.3.0") <= 0)
      return "upgrade";
  } catch {
    return "unknown";
  }
  if (!cluster.spec.accelerator_virtualization?.enabled) return "disabled";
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
  const availability = cordonAvailability(cluster);
  const editable =
    availability !== "hidden" &&
    (requested ||
      (node?.unschedulable === false &&
        (availability === "enabled" || availability === "disabled")));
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
  node?: NodeResourceStatus,
) {
  const selected = requested.includes(device.uuid);
  const supported =
    !node ||
    selected ||
    device.usable != null ||
    node.allocatable?.accelerator_groups?.nvidia_gpu;
  return {
    state: supported ? gpuSchedulingState(device.usable, selected) : undefined,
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
    latest.id !== before.id ||
    (nodePolicy(before, name)?.disable === true) !==
      (nodePolicy(latest, name)?.disable === true) ||
    original.length !== current.length ||
    original.some((uuid) => !current.includes(uuid))
  );
}

export function cordonChoices(cluster: Cluster, name: string) {
  const selected = cordonSelection(cluster, name);
  const devices =
    cluster.status?.resource_info?.node_resources?.[name]?.devices ?? [];
  return [
    ...new Set([
      ...devices
        .filter((device) => device.usable === true)
        .map((device) => device.uuid),
      ...selected,
    ]),
  ];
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
