import type { AcceleratorSample } from "@/foundation/accelerator/accelerator-observations";
import { getReplicaNodeId } from "@/foundation/accelerator/gpu-device-resources";
import { formatToDecimal } from "@/foundation/role/unit";
import type { EndpointResourceStatus } from "@/foundation/types/resource-types";

const CPU_COUNTER = "neutree_endpoint_replica_cpu_usage_seconds_total";
const CPU_CORES = "neutree_endpoint_replica_cpu_usage_cores";
const MEMORY = "neutree_endpoint_replica_memory_working_set_bytes";
const METRICS = new Set([CPU_COUNTER, CPU_CORES, MEMORY]);

type ContainerUsage = {
  runtime: string | null;
  at: number;
  cpu?: number;
  memory?: number;
};

const add = (total: number | null, value?: number | null) =>
  total == null || value == null ? null : total + value;

function resourceUsageMetric(
  used: number | null,
  allocated: number | null,
  digits: number,
) {
  const comparable = used != null && allocated != null && allocated > 0;
  let excessLabel: string | null = null;
  if (comparable && used > allocated) {
    const step = 10 ** -digits;
    excessLabel =
      used < allocated + step
        ? `<${step}`
        : formatToDecimal(used - allocated, digits);
  }
  return {
    usedLabel: formatToDecimal(used, digits),
    allocatedLabel: formatToDecimal(allocated, digits),
    percent: comparable ? Math.min(100, (used / allocated) * 100) : null,
    excessLabel,
  };
}

export type ResourceUsageMetric = ReturnType<typeof resourceUsageMetric>;

export function getEndpointResourceUsageSummary(
  resources: EndpointResourceStatus | null | undefined,
  samples: AcceleratorSample[],
) {
  if (!resources?.replicas?.length) return null;
  let reservedCpu: number | null = 0;
  let reservedMemory: number | null = 0;
  const replicas = new Map<string, Map<string, ContainerUsage>>();
  for (const replica of resources.replicas) {
    const node = getReplicaNodeId(replica) ?? "";
    const id = replica.replica_id || replica.instance_id;
    replicas.set(`${node}\0${id}`, new Map());
    reservedCpu = add(reservedCpu, replica.cpu_cores);
    reservedMemory = add(reservedMemory, replica.memory_gib);
  }

  // The API evaluates freshness against its query clock. Use scrape time only for ordering.
  const recent = samples.filter(
    ({ metric, labels, value, observed_at }) =>
      METRICS.has(metric) &&
      labels.workload_role === "backend" &&
      labels.node &&
      labels.replica &&
      labels.container &&
      (labels.instance_id || labels.container_id) &&
      Number.isFinite(value) &&
      value >= 0 &&
      Number.isFinite(observed_at),
  );
  recent.sort((a, b) => b.observed_at - a.observed_at);
  for (const { metric, labels, value, observed_at } of recent) {
    const containers = replicas.get(`${labels.node}\0${labels.replica}`);
    if (!containers) continue;
    const runtime = `${labels.instance_id ?? ""}\0${labels.container_id ?? ""}`;
    let usage = containers.get(labels.container);
    // The first counter identifies a new runtime even before a rate is available.
    if (!usage) {
      usage = { runtime, at: observed_at };
      containers.set(labels.container, usage);
    } else if (runtime !== usage.runtime) {
      // Two runtimes at the newest timestamp cannot be disambiguated.
      if (observed_at === usage.at) usage.runtime = null;
      continue;
    }
    if (metric === CPU_CORES) usage.cpu ??= value;
    if (metric === MEMORY) usage.memory ??= value / 1024 ** 3;
  }

  let cpu: number | null = 0;
  let memory: number | null = 0;
  for (const containers of replicas.values()) {
    if (!containers.size) {
      cpu = null;
      memory = null;
      break;
    }
    for (const usage of containers.values()) {
      cpu = add(cpu, usage.runtime ? usage.cpu : null);
      memory = add(memory, usage.runtime ? usage.memory : null);
    }
  }
  return {
    cpu: resourceUsageMetric(cpu, reservedCpu, 2),
    memory: resourceUsageMetric(memory, reservedMemory, 1),
  };
}
