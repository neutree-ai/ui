import {
  type AcceleratorSample,
  allocationFallbackReadings,
  type GpuAllocation,
  reading,
} from "@/foundation/accelerator/accelerator-observations";

type ReplicaGroupUsage = {
  actualMiB: number | null;
  /** Percent, 0–100. */
  averageUtilization: number | null;
  /** Percent, 0–100. */
  peakUtilization: number | null;
};

const MEMORY_METRIC = "neutree_endpoint_replica_accelerator_memory_used_bytes";
const UTILIZATION_METRIC =
  "neutree_endpoint_replica_accelerator_utilization_ratio";

const allKnown = (values: Array<number | null>): values is number[] =>
  values.length > 0 && values.every((value) => value != null);

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

/**
 * A replica's measured usage across its devices. Each figure is reported only
 * when every device has a reading, so a partial total never passes for the
 * whole replica.
 */
export function replicaGroupUsage(
  allocations: GpuAllocation[],
  samples: AcceleratorSample[],
): ReplicaGroupUsage {
  const valuesOf = (metric: string) =>
    allocations.map(
      (allocation) =>
        reading(samples, metric, allocation.node, allocation.uuid, allocation)
          ?.value ?? null,
    );
  const memory = valuesOf(MEMORY_METRIC);
  const utilization = utilizationAcrossGpus(
    valuesOf(UTILIZATION_METRIC).map((value) =>
      value == null ? null : value * 100,
    ),
  );
  return {
    actualMiB: allKnown(memory) ? sum(memory) / 1024 ** 2 : null,
    averageUtilization: utilization?.average ?? null,
    peakUtilization: utilization?.peak ?? null,
  };
}

type CardReplicaUtilization = {
  /** Percent, 0–100, of the busiest replica on the card. */
  value: number | null;
  /** More than one replica shares the card, so `value` is a peak. */
  shared: boolean;
  /** Each replica's percent, in allocation order; null where unsampled. */
  replicas: Array<number | null>;
};

/**
 * This Endpoint's utilization on one physical card. Replicas sharing the card
 * report separately, and the card shows the busiest one
 * (`allocationFallbackReadings`); it has a figure only when every replica has a
 * reading.
 */
export function cardReplicaUtilization(
  allocations: GpuAllocation[],
  samples: AcceleratorSample[],
): CardReplicaUtilization {
  const { utilization, utilizationByAllocation } = allocationFallbackReadings(
    samples,
    allocations,
  );
  return {
    value: utilization ? utilization.value * 100 : null,
    shared: allocations.length > 1,
    replicas: utilizationByAllocation.map((sample) =>
      sample ? sample.value * 100 : null,
    ),
  };
}

/**
 * The Endpoint's utilization across its cards, from each card's figure. Null
 * unless every card has one, so a partial average never passes for the whole
 * Endpoint.
 */
export function utilizationAcrossGpus(
  cards: Array<number | null>,
): { average: number; peak: number } | null {
  if (!allKnown(cards)) return null;
  return { average: sum(cards) / cards.length, peak: Math.max(...cards) };
}
