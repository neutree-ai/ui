import { describe, expect, it } from "vitest";
import type { AcceleratorSample } from "@/foundation/accelerator/accelerator-observations";
import { replicaHostUsage } from "./host-usage";

const now = 1000;
const sample = (
  metric: string,
  value: number,
  labels: Record<string, string> = {},
  at = 990,
): AcceleratorSample => ({
  metric: `neutree_endpoint_replica_${metric}`,
  value,
  observed_at: at,
  labels: {
    node: "worker",
    replica: "replica-a",
    instance_id: "actor-long-id",
    container: "Backend",
    container_id: "container-a",
    workload_role: "backend",
    ...labels,
  },
});
describe("replicaHostUsage", () => {
  it("uses replica identity instead of the Ray Actor instance id and converts bytes to GiB", () => {
    expect(
      replicaHostUsage(
        [
          sample("cpu_usage_cores", 0.5),
          sample("memory_working_set_bytes", 1024 ** 3),
          sample("cpu_usage_cores", 9, {
            replica: "other",
            instance_id: "actor-other",
            container_id: "container-other",
          }),
        ],
        "worker",
        "replica-a",
        now,
      ),
    ).toEqual({ cpuCores: 0.5, memoryGiB: 1 });
  });
  it("sums containers, deduplicating duplicate scrape targets", () => {
    const samples = [
      sample("cpu_usage_cores", 0.5),
      sample("memory_working_set_bytes", 1024 ** 3),
      sample("cpu_usage_cores", 0.25, {
        container: "sidecar",
        container_id: "sidecar-a",
      }),
      sample("memory_working_set_bytes", 256 * 1024 ** 2, {
        container: "sidecar",
        container_id: "sidecar-a",
      }),
    ];
    expect(
      replicaHostUsage([...samples, ...samples], "worker", "replica-a", now),
    ).toEqual({ cpuCores: 0.75, memoryGiB: 1.25 });
  });
  it("does not reuse an old container's CPU rate when the replacement only has a first scrape", () => {
    expect(
      replicaHostUsage(
        [
          sample("cpu_usage_cores", 2, {}, 980),
          sample("memory_working_set_bytes", 2 * 1024 ** 3, {}, 980),
          sample("cpu_usage_seconds_total", 3, { container_id: "new" }, 995),
          sample(
            "memory_working_set_bytes",
            1024 ** 3,
            { container_id: "new" },
            995,
          ),
        ],
        "worker",
        "replica-a",
        now,
      ),
    ).toEqual({ cpuCores: null, memoryGiB: 1 });
  });
  it("keeps zero usage distinct from missing, stale and partial data", () => {
    expect(
      replicaHostUsage(
        [sample("cpu_usage_cores", 0), sample("memory_working_set_bytes", 0)],
        "worker",
        "replica-a",
        now,
      ),
    ).toEqual({ cpuCores: 0, memoryGiB: 0 });
    expect(
      replicaHostUsage(
        [sample("cpu_usage_cores", 1, {}, 900)],
        "worker",
        "replica-a",
        now,
      ),
    ).toEqual({ cpuCores: null, memoryGiB: null });
    expect(
      replicaHostUsage(
        [
          sample("cpu_usage_cores", 1),
          sample("memory_working_set_bytes", 1024 ** 3),
          sample("cpu_usage_seconds_total", 3, {
            container: "sidecar",
            container_id: "sidecar-a",
          }),
        ],
        "worker",
        "replica-a",
        now,
      ),
    ).toEqual({ cpuCores: null, memoryGiB: null });
  });
});
