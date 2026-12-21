import { describe, expect, it } from "vitest";
import type { AcceleratorSample } from "@/foundation/accelerator/accelerator-observations";
import type { ReplicaDeviceAllocation } from "@/foundation/types/resource-types";
import { getEndpointResourceUsageSummary } from "./resource-usage";

const devices = ["GPU-1", "GPU-2"].map((uuid) => ({
  uuid,
  node_id: "worker",
  product: "Tesla-T4",
  memory_mib: 8192,
  core_units: 100,
}));
const replica = {
  node_id: "worker",
  instance_id: "replica-a",
  cpu_cores: 2,
  memory_gib: 4,
};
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
    instance_id: "replica-a",
    container: "backend",
    container_id: "container-a",
    workload_role: "backend",
    ...labels,
  },
});
const summary = (
  samples: AcceleratorSample[],
  replicas: ReplicaDeviceAllocation[] = [replica],
) => getEndpointResourceUsageSummary({ replicas }, samples);

describe("Endpoint resource usage summary", () => {
  it("counts each replica once across nodes and GPUs, using the latest reading per container", () => {
    const other = {
      node: "worker-b",
      replica: "b",
      instance_id: "b",
      container_id: "container-b",
    };
    const sidecar = { container: "sidecar", container_id: "sidecar-a" };
    const samples = [
      sample("cpu_usage_cores", 9, {}, 980),
      sample("cpu_usage_cores", 0.125),
      sample("cpu_usage_cores", 0.25, sidecar),
      sample("cpu_usage_cores", 0.5, other),
      sample("memory_working_set_bytes", 512 * 1024 ** 2),
      sample("memory_working_set_bytes", 256 * 1024 ** 2, sidecar),
      sample("memory_working_set_bytes", 2 * 1024 ** 3, other),
      sample(
        "cpu_usage_cores",
        9,
        {
          replica: "other",
          instance_id: "other",
          container_id: "container-other",
        },
        995,
      ),
      sample(
        "cpu_usage_cores",
        8,
        { ...other, node: "worker", container_id: "old-b" },
        995,
      ),
    ];
    expect(
      summary(
        [...samples, ...samples],
        [
          { ...replica, devices },
          { ...replica, node_id: "worker-b", instance_id: "b", cpu_cores: 1.5 },
        ],
      ),
    ).toMatchObject({
      cpu: { usedLabel: "0.88", allocatedLabel: "3.50", percent: 25 },
      memory: { usedLabel: "2.8", allocatedLabel: "8.0", percent: 34.375 },
    });
  });

  it("drops old readings when only the restarted container's first CPU counter is available", () => {
    expect(
      summary([
        sample("cpu_usage_cores", 2, {}, 980),
        sample("memory_working_set_bytes", 2 * 1024 ** 3, {}, 980),
        sample("cpu_usage_seconds_total", 3, { container_id: "new" }, 995),
      ]),
    ).toMatchObject({
      cpu: { usedLabel: null, percent: null },
      memory: { usedLabel: null, percent: null },
    });
  });

  it("keeps the memory total when a new replica has no CPU rate", () => {
    const other = { replica: "b", instance_id: "b", container_id: "b" };
    expect(
      summary(
        [
          sample("cpu_usage_cores", 0.2),
          sample("memory_working_set_bytes", 512 * 1024 ** 2),
          sample("cpu_usage_seconds_total", 1, other),
          sample("memory_working_set_bytes", 1024 ** 3, other),
        ],
        [replica, { ...replica, instance_id: "b" }],
      ),
    ).toMatchObject({
      cpu: { usedLabel: null, allocatedLabel: "4.00", percent: null },
      memory: { usedLabel: "1.5", allocatedLabel: "8.0", percent: 18.75 },
    });
  });

  it.each([
    [
      sample("cpu_usage_cores", 1),
      sample("cpu_usage_cores", 2, { container_id: "new" }),
    ],
    [
      sample("cpu_usage_cores", 1),
      sample("cpu_usage_seconds_total", 3, {
        container: "sidecar",
        container_id: "sidecar-a",
      }),
    ],
  ])("keeps ambiguous or partial usage unknown %#", (...samples) => {
    expect(summary(samples)?.cpu.usedLabel).toBeNull();
  });

  it.each([
    { allocated: 2.528, used: 1.264, percent: 50, shown: ["1.26", "2.53"] },
    {
      allocated: 1,
      used: 1.001,
      percent: 100,
      shown: ["1.00", "1.00"],
      excess: "<0.01",
    },
    {
      allocated: 2,
      used: 2.01,
      percent: 100,
      shown: ["2.01", "2.00"],
      excess: "0.01",
    },
    { allocated: 2, used: 0, percent: 0, shown: ["0.00", "2.00"] },
    { allocated: 0, used: 0.5, percent: null, shown: ["0.50", "0.00"] },
    { allocated: 2, used: undefined, percent: null, shown: [null, "2.00"] },
    {
      allocated: 2,
      used: 3.166,
      percent: 100,
      shown: ["3.17", "2.00"],
      excess: "1.17",
    },
  ])(
    "compares usage $used with reservation $allocated",
    ({ allocated, used, percent, shown, excess }) => {
      const samples = used == null ? [] : [sample("cpu_usage_cores", used)];
      const cpu = summary(samples, [{ ...replica, cpu_cores: allocated }])?.cpu;
      expect([cpu?.usedLabel, cpu?.allocatedLabel]).toEqual(shown);
      expect(cpu?.percent).toBe(percent);
      expect(cpu?.excessLabel).toBe(excess ?? null);
    },
  );

  it("keeps observed usage when an older snapshot omits both reservations", () => {
    expect(
      summary(
        [
          sample("cpu_usage_cores", 1),
          sample("memory_working_set_bytes", 1024 ** 3),
        ],
        [{ node_id: "worker", instance_id: "replica-a", devices }],
      ),
    ).toMatchObject({
      cpu: { usedLabel: "1.00", allocatedLabel: null, percent: null },
      memory: { usedLabel: "1.0", allocatedLabel: null, percent: null },
    });
  });

  it("reports a small memory excess at memory display precision", () => {
    const samples = [
      sample("memory_working_set_bytes", 4 * 1024 ** 3 + 1024 ** 2),
    ];
    expect(summary(samples)?.memory.excessLabel).toBe("<0.1");
  });
});
