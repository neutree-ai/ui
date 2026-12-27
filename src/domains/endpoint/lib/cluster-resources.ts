import type { EndpointClusterRef } from "@/domains/endpoint/types";
import {
  getNodeSpec,
  gpuSchedulingState,
} from "@/foundation/accelerator/device-resource-utils";
import {
  countFullCardAvailableDevicesByProduct,
  countPhysicalDevicesByProduct,
} from "@/foundation/accelerator/gpu-device-resources";
import type {
  AcceleratorProductResources,
  ClusterNodeSpec,
  ClusterResourceInfo,
  NodeResourceStatus,
  ResourceInfo,
} from "@/foundation/types/resource-types";

export function placementInventory(
  cluster?: EndpointClusterRef,
  info = cluster?.status?.resource_info,
) {
  if (!info?.node_resources || !cluster?.spec.nodes?.length) return info;
  const nodes = { ...info.node_resources };
  for (const nodeSpec of cluster.spec.nodes) {
    const nodeResource = nodes[nodeSpec.name];
    if (!nodeResource) continue;
    const { unschedulable, cordonedDeviceIDs } = nodePlacement(
      nodeResource,
      nodeSpec,
    );
    nodes[nodeSpec.name] = {
      ...nodeResource,
      unschedulable,
      devices: nodeResource.devices?.map((device) =>
        cordonedDeviceIDs.has(device.uuid)
          ? { ...device, unschedulable: true }
          : device,
      ),
    };
  }
  return { ...info, node_resources: nodes };
}

export function nodePlacement(
  nodeResource: NodeResourceStatus | undefined,
  nodeSpec?: ClusterNodeSpec,
) {
  return {
    unschedulable:
      nodeResource?.unschedulable === true || nodeSpec?.disable === true,
    cordonedDeviceIDs: new Set(nodeSpec?.cordon_devices ?? []),
  };
}

export function deviceSchedulingState(
  nodeSpecs: EndpointClusterRef["spec"]["nodes"],
  nodeName: string,
  uuid: string,
  unschedulable: boolean | null | undefined,
) {
  const desiredUnschedulable =
    getNodeSpec(nodeSpecs, nodeName)?.cordon_devices?.includes(uuid) ?? false;
  if (unschedulable == null && !desiredUnschedulable) return undefined;
  return gpuSchedulingState(
    unschedulable,
    nodeSpecs == null ? undefined : desiredUnschedulable,
  );
}

export function schedulingResources(
  info: ClusterResourceInfo | null | undefined,
) {
  if (
    !info?.node_resources ||
    !Object.values(info.node_resources).some((node) => node.unschedulable)
  )
    return info;
  const nodes = Object.fromEntries(
    Object.entries(info.node_resources).filter(
      ([, node]) => !node.unschedulable,
    ),
  );
  return {
    ...info,
    node_resources: nodes,
    allocatable: cachePoolResources(nodes, "allocatable"),
    available: cachePoolResources(nodes, "available"),
  };
}

type ClusterResourceSummary = {
  cpu: { available: number; total: number };
  memory: { available: number; total: number };
};

type AcceleratorOption = {
  label: string;
  value: string;
  type: string;
  product: string;
  available: number; // Fully free cards, or the aggregate fallback
  total: number; // Physical cards, or the aggregate fallback
  memoryTotalMiB?: number | null;
  virtualizationMemoryMiB?: number | null;
  virtualizationCoreUnits?: number | null;
};

/**
 * Single-node max resources for endpoint form
 * Since TP (Tensor Parallelism) requires single-node deployment,
 * the max values should be based on a single node, not cluster totals.
 */
type SingleNodeMax = {
  nodeName: string;
  cpu: { available: number; total: number };
  memory: { available: number; total: number };
  gpu: { available: number; total: number };
};

type ParsedClusterResources = {
  summary: ClusterResourceSummary | null;
  acceleratorOptions: AcceleratorOption[];
};

const isFiniteNumber = (value: number | null | undefined): value is number =>
  Number.isFinite(value);

const withAcceleratorMetrics = (
  option: Omit<
    AcceleratorOption,
    "memoryTotalMiB" | "virtualizationMemoryMiB" | "virtualizationCoreUnits"
  >,
  metrics: Pick<
    AcceleratorOption,
    "memoryTotalMiB" | "virtualizationMemoryMiB" | "virtualizationCoreUnits"
  >,
): AcceleratorOption => {
  const next: AcceleratorOption = { ...option };

  if (isFiniteNumber(metrics.memoryTotalMiB)) {
    next.memoryTotalMiB = metrics.memoryTotalMiB;
  }
  if (isFiniteNumber(metrics.virtualizationMemoryMiB)) {
    next.virtualizationMemoryMiB = metrics.virtualizationMemoryMiB;
  }
  if (isFiniteNumber(metrics.virtualizationCoreUnits)) {
    next.virtualizationCoreUnits = metrics.virtualizationCoreUnits;
  }

  return next;
};

const getProductDeviceMemoryTotalMiB = (
  nodeResources: Record<string, NodeResourceStatus> | null | undefined,
  product: string,
) => {
  const memoryValues = Object.values(nodeResources ?? {})
    .flatMap((nodeStatus) => nodeStatus.devices ?? [])
    .filter((device) => device.product === product)
    .map((device) => device.allocatable?.memory_mib)
    .filter((memoryMiB): memoryMiB is number => Number.isFinite(memoryMiB));

  if (memoryValues.length === 0) {
    return undefined;
  }

  return Math.max(...memoryValues);
};

const getProductMemoryTotalMiB = (
  resourceInfo: ClusterResourceInfo,
  type: string,
  product: string,
  productResources?: AcceleratorProductResources,
) => {
  const metadataMemoryTotalMiB =
    resourceInfo.accelerator_metadata?.[type]?.products?.[product]
      ?.memory_total_mib;
  if (Number.isFinite(metadataMemoryTotalMiB)) {
    return metadataMemoryTotalMiB;
  }

  const deviceMemoryTotalMiB = getProductDeviceMemoryTotalMiB(
    resourceInfo.node_resources,
    product,
  );
  if (Number.isFinite(deviceMemoryTotalMiB)) {
    return deviceMemoryTotalMiB;
  }

  const aggregateMemoryMiB = productResources?.virtualization?.memory_mib;
  const quantity = productResources?.quantity;
  if (
    Number.isFinite(aggregateMemoryMiB) &&
    Number.isFinite(quantity) &&
    Number(quantity) > 0
  ) {
    return Math.ceil(Number(aggregateMemoryMiB) / Number(quantity));
  }

  return undefined;
};

export function parseClusterResources(
  resourceInfo: ClusterResourceInfo | null | undefined,
  translateAcceleratorType: (type: string) => string,
): ParsedClusterResources {
  if (!resourceInfo) {
    return { summary: null, acceleratorOptions: [] };
  }

  const allocatable = resourceInfo.allocatable;
  const available = resourceInfo.available;

  if (!allocatable || !available) {
    return { summary: null, acceleratorOptions: [] };
  }

  const summary: ClusterResourceSummary = {
    cpu: {
      available: available.cpu || 0,
      total: allocatable.cpu || 0,
    },
    memory: {
      available: available.memory || 0,
      total: allocatable.memory || 0,
    },
  };

  const acceleratorOptions: AcceleratorOption[] = [];
  // Device details are the physical inventory. The aggregate view can lag
  // behind them or describe scheduler allocations differently, so prefer the
  // same device rows that Cluster Resources and placement use whenever they
  // exist for a product.
  const physicalDeviceTotals = countPhysicalDevicesByProduct(
    resourceInfo.node_resources,
  );
  const physicalDevicesFree = countFullCardAvailableDevicesByProduct(
    resourceInfo.node_resources,
  );
  const productCounts = (
    product: string,
    aggregateAvailable: number,
    aggregateTotal: number,
  ) => {
    const physicalTotal = physicalDeviceTotals.get(product);

    return physicalTotal === undefined
      ? { available: aggregateAvailable, total: aggregateTotal }
      : {
          available: physicalDevicesFree.get(product) ?? 0,
          total: physicalTotal,
        };
  };

  if (allocatable.accelerator_groups) {
    for (const [type, allocatableGroup] of Object.entries(
      allocatable.accelerator_groups,
    )) {
      const availableGroup = available.accelerator_groups?.[type];
      const availableQuantity = availableGroup?.quantity || 0;
      const totalQuantity = allocatableGroup.quantity || 0;

      const translatedType = translateAcceleratorType(type);

      const addProductOption = (
        product: string,
        counts: { available: number; total: number },
        productResources?: AcceleratorProductResources,
        availableProduct?: AcceleratorProductResources,
      ) =>
        acceleratorOptions.push(
          withAcceleratorMetrics(
            {
              label: `${translatedType} - ${product}`,
              value: `${type}:${product}`,
              type,
              product,
              ...counts,
            },
            {
              memoryTotalMiB: getProductMemoryTotalMiB(
                resourceInfo,
                type,
                product,
                productResources,
              ),
              virtualizationMemoryMiB:
                availableProduct?.virtualization?.memory_mib,
              virtualizationCoreUnits:
                availableProduct?.virtualization?.core_units,
            },
          ),
        );

      const allocatableProducts = allocatableGroup.products;

      if (allocatableProducts && Object.keys(allocatableProducts).length > 0) {
        for (const [product, productResources] of Object.entries(
          allocatableProducts,
        )) {
          const availableProduct = availableGroup?.products?.[product];
          const counts = productCounts(
            product,
            availableProduct?.quantity || 0,
            productResources.quantity || 0,
          );

          addProductOption(product, counts, productResources, availableProduct);
        }
      } else if (
        allocatableGroup.product_groups &&
        Object.keys(allocatableGroup.product_groups).length > 0
      ) {
        for (const [product, productTotal] of Object.entries(
          allocatableGroup.product_groups,
        )) {
          const productAvailable =
            availableGroup?.product_groups?.[product] || 0;
          const counts = productCounts(product, productAvailable, productTotal);

          addProductOption(product, counts);
        }
      } else {
        acceleratorOptions.push({
          label: translatedType,
          value: `${type}:generic`,
          type,
          product: "",
          available: availableQuantity,
          total: totalQuantity,
        });
      }
    }
  }

  return { summary, acceleratorOptions };
}

/**
 * Find the best node for a given accelerator type:product combination,
 * or the best node for CPU-only inference when no accelerator is specified.
 *
 * Algorithm:
 * When acceleratorType is provided:
 * 1. Find all nodes that have the specified accelerator product
 * 2. From those nodes, find the ones with the maximum GPU count (available)
 * 3. Among nodes with max GPU, use (cpu + memory) as a tiebreaker score
 * 4. Return the resources of the best node (both available and total/allocatable)
 *
 * When acceleratorType is not provided (CPU-only inference):
 * 1. Consider all nodes as candidates (gpu is reported as 0)
 * 2. Select the node with the highest (cpu + memory) available score
 *
 * This is needed because TP (Tensor Parallelism) requires single-node deployment,
 * so the max values should be based on a single node's capacity.
 */
export function findBestNodeForAccelerator(
  nodeResources: Record<string, NodeResourceStatus> | null | undefined,
  acceleratorType?: string,
  acceleratorProduct?: string,
): SingleNodeMax | null {
  if (!nodeResources) {
    return null;
  }

  const candidateNodes: Array<{
    nodeName: string;
    gpu: { available: number; total: number };
    cpu: { available: number; total: number };
    memory: { available: number; total: number };
  }> = [];

  const hasAccelerator = !!acceleratorType;

  for (const [nodeName, status] of Object.entries(nodeResources)) {
    const available = status.available;
    const allocatable = status.allocatable;
    if (!available) continue;

    if (!hasAccelerator) {
      candidateNodes.push({
        nodeName,
        gpu: { available: 0, total: 0 },
        cpu: {
          available: available.cpu || 0,
          total: allocatable?.cpu || 0,
        },
        memory: {
          available: available.memory || 0,
          total: allocatable?.memory || 0,
        },
      });
      continue;
    }

    const accGroupAvailable = available.accelerator_groups?.[acceleratorType];
    if (!accGroupAvailable) continue;

    let gpuAvailable = 0;
    let gpuTotal = 0;
    const product = acceleratorProduct || "";
    const allocatableAccGroup =
      allocatable?.accelerator_groups?.[acceleratorType];
    const fullCardAvailableDevices = countFullCardAvailableDevicesByProduct({
      [nodeName]: status,
    }).get(product);

    if (product === "" || product === "generic") {
      gpuAvailable = accGroupAvailable.quantity || 0;
      gpuTotal = allocatableAccGroup?.quantity || 0;
    } else if (
      accGroupAvailable.products?.[product] !== undefined ||
      allocatableAccGroup?.products?.[product] !== undefined
    ) {
      gpuAvailable =
        fullCardAvailableDevices ??
        accGroupAvailable.products?.[product]?.quantity ??
        0;
      gpuTotal = allocatableAccGroup?.products?.[product]?.quantity ?? 0;
    } else if (
      accGroupAvailable.product_groups?.[product] !== undefined ||
      allocatableAccGroup?.product_groups?.[product] !== undefined
    ) {
      gpuAvailable =
        fullCardAvailableDevices ??
        accGroupAvailable.product_groups?.[product] ??
        0;
      gpuTotal = allocatableAccGroup?.product_groups?.[product] ?? 0;
    } else {
      continue;
    }

    candidateNodes.push({
      nodeName,
      gpu: { available: gpuAvailable, total: gpuTotal },
      cpu: {
        available: available.cpu || 0,
        total: allocatable?.cpu || 0,
      },
      memory: {
        available: available.memory || 0,
        total: allocatable?.memory || 0,
      },
    });
  }

  if (candidateNodes.length === 0) {
    return null;
  }

  const maxGpu = Math.max(...candidateNodes.map((n) => n.gpu.available));
  const rankedNodes = hasAccelerator
    ? candidateNodes.filter((n) => n.gpu.available === maxGpu)
    : candidateNodes;
  const bestNode = rankedNodes.reduce((best, current) => {
    const bestScore = best.cpu.available + best.memory.available;
    const currentScore = current.cpu.available + current.memory.available;
    return currentScore > bestScore ? current : best;
  });

  return {
    nodeName: bestNode.nodeName,
    cpu: bestNode.cpu,
    memory: bestNode.memory,
    gpu: bestNode.gpu,
  };
}

// Sum only the eligible nodes; keeping cluster-wide totals would overstate
// capacity when inference must colocate with a node-local cache.
export function cachePoolResources(
  nodes: Record<string, NodeResourceStatus>,
  field: "allocatable" | "available",
): ResourceInfo {
  const groups: NonNullable<ResourceInfo["accelerator_groups"]> = {};
  const total: ResourceInfo = { cpu: 0, memory: 0, accelerator_groups: groups };
  for (const node of Object.values(nodes)) {
    const resource = node[field];
    total.cpu += resource?.cpu ?? 0;
    total.memory += resource?.memory ?? 0;
    for (const [type, group] of Object.entries(
      resource?.accelerator_groups ?? {},
    )) {
      const sum = groups[type] ?? {
        quantity: 0,
        product_groups: {},
        products: {},
      };
      groups[type] = sum;
      sum.product_groups ??= {};
      sum.products ??= {};
      sum.quantity += group.quantity ?? 0;
      for (const [product, count] of Object.entries(
        group.product_groups ?? {},
      )) {
        sum.product_groups[product] =
          (sum.product_groups[product] ?? 0) + count;
      }
      for (const [product, value] of Object.entries(group.products ?? {})) {
        const accumulated = sum.products[product] ?? { quantity: 0 };
        sum.products[product] = accumulated;
        accumulated.quantity += value.quantity ?? 0;
        if (value.virtualization) {
          accumulated.virtualization ??= { memory_mib: 0, core_units: 0 };
          accumulated.virtualization.memory_mib =
            (accumulated.virtualization.memory_mib ?? 0) +
            (value.virtualization.memory_mib ?? 0);
          accumulated.virtualization.core_units =
            (accumulated.virtualization.core_units ?? 0) +
            (value.virtualization.core_units ?? 0);
        }
      }
    }
  }
  return total;
}
