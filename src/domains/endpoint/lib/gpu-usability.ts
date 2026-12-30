import {
  type GpuDeviceResourceRow,
  getFractionalGpuCoreRequirement,
  isDeviceAvailableForFullCardAllocation,
} from "@/foundation/accelerator/gpu-device-resources";
import type { NodeResourceStatus } from "@/foundation/types/resource-types";

/** What one endpoint replica asks of the cluster, as the resources panel sees it. */
export type EndpointResourceRequestContext = {
  allocationMode: "full" | "fractional" | "vgpu";
  gpuPerReplica?: number | null;
  cpuPerReplica?: number | null;
  memoryPerReplica?: number | null;
  requestedFullGpuCards: number;
  fullGpuCardCapacity: number;
  fullGpuCapacityExceeded: boolean;
  requestedVirtualCards: number;
  totalVirtualCardCapacity: number;
  requestedVgpuMemoryMiB: number;
  availableVgpuMemoryMiB: number;
  requestedVgpuCoreUnits: number;
  availableVgpuCoreUnits: number;
  memoryMiBPerCard?: number | null;
  coreUnitsPerCard?: number | null;
  vgpuCapacityExceeded: boolean;
};

const getFiniteResourceValue = (
  value: number | null | undefined,
): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/**
 * Whether one replica of `request` could be placed on the device behind `row`.
 * The node's CPU and memory must fit too; `schedulingNodeStatus` is the node as
 * the scheduler sees it (an edit adds the endpoint's own allocations back), and
 * the original row is for display. Even without a request, an idle card must
 * still be eligible for scheduling.
 */
export const isDeviceUsableForRequest = (
  row: GpuDeviceResourceRow,
  request: EndpointResourceRequestContext | undefined,
  schedulingNodeStatus: NodeResourceStatus,
) => {
  if (!row.matchesSelectedAccelerator) return false;
  const schedulingDevice = schedulingNodeStatus.devices?.find(
    (device) => device.uuid === row.uuid && device.product === row.product,
  );
  if (!schedulingDevice) return false;
  if (!request) return isDeviceAvailableForFullCardAllocation(schedulingDevice);

  const cpuPerReplica = Number(request.cpuPerReplica || 0);
  const memoryPerReplica = Number(request.memoryPerReplica || 0);
  const availableCpu = Number(schedulingNodeStatus.available?.cpu);
  const nodeAvailableMemory = Number(schedulingNodeStatus.available?.memory);
  if (
    cpuPerReplica > 0 &&
    Number.isFinite(availableCpu) &&
    availableCpu < cpuPerReplica
  ) {
    return false;
  }
  if (
    memoryPerReplica > 0 &&
    Number.isFinite(nodeAvailableMemory) &&
    nodeAvailableMemory < memoryPerReplica
  ) {
    return false;
  }

  if (request.allocationMode === "full") {
    return isDeviceAvailableForFullCardAllocation(schedulingDevice);
  }

  if (!schedulingDevice.health || schedulingDevice.unschedulable) return false;
  const availableCore =
    getFiniteResourceValue(schedulingDevice.available?.core_units) ?? 0;
  if (request.allocationMode === "fractional") {
    const totalCore = getFiniteResourceValue(
      schedulingDevice.allocatable?.core_units,
    );
    const requiredCore = getFractionalGpuCoreRequirement(
      request.gpuPerReplica,
      totalCore,
    );

    return requiredCore != null && availableCore >= requiredCore;
  }

  const availableMemory =
    getFiniteResourceValue(schedulingDevice.available?.memory_mib) ?? 0;
  const memoryMiBPerCard = Number(request.memoryMiBPerCard || 0);
  const coreUnitsPerCard = Number(request.coreUnitsPerCard || 0);

  if (memoryMiBPerCard > 0 && availableMemory < memoryMiBPerCard) {
    return false;
  }

  if (coreUnitsPerCard > 0 && availableCore < coreUnitsPerCard) {
    return false;
  }

  return availableMemory > 0 && (coreUnitsPerCard <= 0 || availableCore > 0);
};
