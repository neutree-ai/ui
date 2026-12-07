import type { AcceleratorSample } from "@/foundation/accelerator/accelerator-observations";

const CPU_COUNTER = "neutree_endpoint_replica_cpu_usage_seconds_total";
const CPU_CORES = "neutree_endpoint_replica_cpu_usage_cores";
const MEMORY = "neutree_endpoint_replica_memory_working_set_bytes";
const METRICS = new Set([CPU_COUNTER, CPU_CORES, MEMORY]);

type HostUsage = { cpuCores: number | null; memoryGiB: number | null };
const unknown = (): HostUsage => ({ cpuCores: null, memoryGiB: null });

/** Match one replica, deduplicate scrape targets and exclude superseded containers. */
export function replicaHostUsage(
  samples: AcceleratorSample[],
  node: string,
  replica: string,
  now = Date.now() / 1000,
): HostUsage {
  const containers = new Map<string, Map<string, AcceleratorSample[]>>();
  for (const sample of samples) {
    const labels = sample.labels;
    if (
      !METRICS.has(sample.metric) ||
      labels.node !== node ||
      labels.replica !== replica ||
      labels.workload_role !== "backend" ||
      !labels.container ||
      !Number.isFinite(sample.value) ||
      sample.value < 0 ||
      sample.observed_at < now - 90 ||
      sample.observed_at > now + 5
    )
      continue;
    const identity = labels.container_id || labels.instance_id;
    if (!identity) continue;
    let runtimes = containers.get(labels.container);
    if (!runtimes) {
      runtimes = new Map();
      containers.set(labels.container, runtimes);
    }
    const points = runtimes.get(identity) ?? [];
    points.push(sample);
    runtimes.set(identity, points);
  }
  if (!containers.size) return unknown();
  const readings: Array<{ cpu: number | null; memory: number | null }> = [];
  for (const runtimes of containers.values()) {
    const candidates = [...runtimes.values()]
      .map((points) => ({
        points,
        at: Math.max(...points.map((p) => p.observed_at)),
      }))
      .sort((a, b) => b.at - a.at);
    if (candidates.length > 1 && candidates[0].at === candidates[1].at)
      return unknown();
    const points = candidates[0].points;
    const latest = (metric: string) =>
      points
        .filter((p) => p.metric === metric)
        .sort((a, b) => b.observed_at - a.observed_at)[0]?.value ?? null;
    readings.push({ cpu: latest(CPU_CORES), memory: latest(MEMORY) });
  }
  return {
    cpuCores: readings.every((r) => r.cpu != null)
      ? readings.reduce((sum, r) => sum + (r.cpu ?? 0), 0)
      : null,
    memoryGiB: readings.every((r) => r.memory != null)
      ? readings.reduce((sum, r) => sum + (r.memory ?? 0), 0) / 1024 ** 3
      : null,
  };
}
