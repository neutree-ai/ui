import type {
  EndpointClusterRef,
  EndpointPlacement,
  ResourceSpec,
} from "@/domains/endpoint/types";
import { getDeviceOrder } from "@/foundation/accelerator/device-resource-utils";
import { acceleratorFeatureAvailability } from "@/foundation/accelerator/feature-availability";
import { compareNodeLabels } from "@/foundation/type/node-labels";
import type {
  AcceleratorCapabilities,
  ClusterResourceInfo,
} from "@/foundation/types/resource-types";

type Placement = EndpointPlacement | null | undefined;
type Nodes = ClusterResourceInfo["node_resources"] | undefined;
type Labels = NonNullable<EndpointPlacement["node_selector"]>;

function matchesLabels(
  labels: Labels | null | undefined,
  selector?: Labels,
  except?: string,
) {
  return (
    labels == null ||
    Object.entries(selector ?? {}).every(
      ([key, value]) =>
        key === except || (Object.hasOwn(labels, key) && labels[key] === value),
    )
  );
}

export function nodeLabelChoices(nodes: Nodes, selector: Labels, key: string) {
  const keys = new Set<string>();
  const values = new Map<string, number>();
  const matches: string[] = [];
  const entries = Object.entries(nodes ?? {});
  let complete = entries.length > 0;
  for (const [name, { labels }] of entries) {
    if (labels == null) {
      complete = false;
      continue;
    }
    for (const label of Object.keys(labels)) keys.add(label);
    if (matchesLabels(labels, selector)) matches.push(name);
    if (
      key &&
      Object.hasOwn(labels, key) &&
      matchesLabels(labels, selector, key)
    ) {
      const value = labels[key];
      values.set(value, (values.get(value) ?? 0) + 1);
    }
  }
  return {
    keys: Array.from(keys).sort(compareNodeLabels),
    values: Array.from(values).sort(([left], [right]) =>
      left.localeCompare(right),
    ),
    matches: matches.sort(),
    complete,
    total: entries.length,
  };
}

export function placementScope(placement: Placement) {
  if (placement?.device_selector?.length) return "devices";
  return Object.keys(placement?.node_selector ?? {}).length
    ? "labels"
    : "cluster";
}

export function normalizePlacement(value: Placement) {
  const labels = value?.node_selector;
  const devices = value?.device_selector;
  const result: EndpointPlacement = {};
  if (labels && Object.keys(labels).length) result.node_selector = labels;
  if (devices?.length) result.device_selector = devices;
  return result.node_selector || result.device_selector ? result : null;
}

export function toggleDevice(placement: Placement, node: string, id: string) {
  const groups = new Map(
    placement?.device_selector?.map((group) => [group.node, group.ids]),
  );
  const selected = groups.get(node) ?? [];
  const ids = selected.includes(id)
    ? selected.filter((current) => current !== id)
    : [...selected, id];
  if (ids.length) groups.set(node, ids);
  else groups.delete(node);
  return normalizePlacement({
    ...placement,
    device_selector: Array.from(groups, ([node, ids]) => ({ node, ids })),
  });
}

type PlacementDevice = {
  node: string;
  id: string;
  selected: boolean;
  unavailable: boolean;
  excluded?: boolean;
  busy?: boolean;
  order?: number | null;
  freeGiB?: number;
};

export function placementDevices(
  cluster: EndpointClusterRef | undefined,
  resources: ResourceSpec | null,
  nodes: Nodes,
  placement: Placement,
  capabilities: AcceleratorCapabilities | undefined,
) {
  const component =
    cluster?.status?.component_status?.accelerator_virtualization;
  const accelerator = resources?.accelerator;
  const supported =
    accelerator?.type &&
    cluster &&
    acceleratorFeatureAvailability(
      cluster,
      capabilities?.[accelerator.type]?.device_placement,
    ) === "enabled" &&
    typeof component === "object" &&
    component !== null &&
    "phase" in component &&
    component.phase === "Ready" &&
    "managed" in component &&
    component.managed === true &&
    Number(resources?.gpu) > 0;
  const options = new Map<string, PlacementDevice>();
  for (const group of placement?.device_selector ?? []) {
    for (const id of group.ids) {
      options.set(`${group.node}/${id}`, {
        node: group.node,
        id,
        selected: true,
        unavailable: true,
      });
    }
  }
  if (supported) {
    for (const [node, info] of Object.entries(nodes ?? {})) {
      const excluded = !matchesLabels(info.labels, placement?.node_selector);
      for (const device of info.devices ?? []) {
        if (!device.uuid || device.product !== accelerator.product) continue;
        const key = `${node}/${device.uuid}`;
        if (excluded && !options.has(key)) continue;
        options.set(key, {
          node,
          id: device.uuid,
          order: getDeviceOrder(device.order),
          busy:
            device.available?.memory_mib === 0 ||
            device.available?.core_units === 0,
          freeGiB:
            device.available?.memory_mib == null
              ? undefined
              : device.available.memory_mib / 1024,
          excluded,
          selected: options.get(key)?.selected ?? false,
          unavailable:
            !device.health || info.ready === false || device.usable === false,
        });
      }
    }
  }
  return Array.from(options.values()).sort(
    (left, right) =>
      left.node.localeCompare(right.node) ||
      (left.order ?? Infinity) - (right.order ?? Infinity) ||
      left.id.localeCompare(right.id),
  );
}

export function groupPlacementDevices(
  devices: PlacementDevice[],
  search: string,
  onlySelected: boolean,
) {
  const query = search.trim().toLowerCase();
  const groups = new Map<
    string,
    { total: number; selected: number; visible: PlacementDevice[] }
  >();
  for (const device of devices) {
    const group = groups.get(device.node) ?? {
      total: 0,
      selected: 0,
      visible: [] as PlacementDevice[],
    };
    group.total++;
    if (device.selected) group.selected++;
    if (
      (!onlySelected || device.selected) &&
      `${device.node} ${device.id} ${device.order ?? ""}`
        .toLowerCase()
        .includes(query)
    ) {
      group.visible.push(device);
    }
    groups.set(device.node, group);
  }
  return Array.from(groups).filter(([, group]) => group.visible.length);
}

export function selectedPoolCapacity(nodes: Nodes, placement: Placement) {
  if (!nodes || !placement) return nodes;
  const selector = placement.node_selector;
  if (!placement.device_selector?.length) {
    return selector
      ? Object.fromEntries(
          Object.entries(nodes).filter(([, info]) =>
            matchesLabels(info.labels, selector),
          ),
        )
      : nodes;
  }
  const pool: NonNullable<Nodes> = {};
  for (const { node, ids } of placement.device_selector) {
    const info = nodes[node];
    if (!info || !matchesLabels(info.labels, selector)) continue;
    pool[node] = {
      ...info,
      devices: info.devices
        ?.filter(
          (device) => ids.includes(device.uuid) && device.usable !== false,
        )
        .map((device) => ({ ...device, available: device.allocatable })),
    };
  }
  return pool;
}

export function placementDetails(value: Placement, clusterType?: string) {
  const placement = normalizePlacement(value);
  if (clusterType === "ssh" || (!placement && clusterType !== "kubernetes")) {
    return null;
  }
  return {
    labels: Object.entries(placement?.node_selector ?? {}).sort(
      ([left], [right]) => compareNodeLabels(left, right),
    ),
    groups: (placement?.device_selector ?? [])
      .map(({ node, ids }) => ({ node, ids: [...ids].sort() }))
      .sort((left, right) => left.node.localeCompare(right.node)),
  };
}

export function placementSummary(value: Placement) {
  const labels = Object.entries(value?.node_selector ?? {})
    .map(([key, label]) => `${key}=${label}`)
    .sort();
  const devices = (value?.device_selector ?? [])
    .map(({ node, ids }) => `${node} · ${[...ids].sort().join(", ")}`)
    .sort();
  return [...labels, ...devices].join(" · ");
}
