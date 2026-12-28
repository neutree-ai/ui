import { describe, expect, it } from "vitest";
import { makeAcceleratorSample } from "@/foundation/testing/resource-builders";
import {
  actualUsageMarkerState,
  allocationComposition,
  allocationFallbackReadings,
  currentAllocationKey,
  deviceReadings,
  emptyAllocationInteraction,
  endpointAllocationUsedMiB,
  enterAllocationInteraction,
  formatReservationOverage,
  type GpuAllocation,
  gpuAllocations,
  groupGpuAllocationsByEndpoint,
  hardwareValue,
  isNvidiaAccelerator,
  leaveAllocationInteraction,
  nodeL1CacheByNode,
  nodeReading,
  reading,
  replicaSummary,
  replicaUsage,
  reservationOverage,
  retainAllocationInteraction,
  sampleAge,
  splitGpuEndpointAllocations,
  visibleHardwareFields,
} from "./accelerator-observations";

const metric = "neutree_endpoint_replica_accelerator_memory_used_bytes";
const allocation: GpuAllocation = {
  endpoint: "a",
  workspace: "w",
  model: "m",
  node: "node",
  uuid: "gpu",
  instance: "pod-a",
  replica: "pod-a",
  memoryMiB: 100,
};
const sample = (value = 0, labels: Record<string, string> = {}, age = 0) =>
  makeAcceleratorSample(
    metric,
    value,
    {
      endpoint: "a",
      instance_id: "pod-a",
      replica: "pod-a",
      vdevice_index: "0",
      ...labels,
    },
    Date.now() / 1000 - age,
  );
describe("accelerator readings", () => {
  it("does not conflate nodes, replicas, endpoints or vGPU slices", () => {
    for (const labels of [
      { node: "other" },
      { replica: "other" },
      { endpoint: "other" },
    ] as Record<string, string>[])
      expect(
        reading([sample(40, labels)], metric, "node", "gpu", allocation),
      ).toBeUndefined();
    expect(
      reading(
        [sample(40), sample(60, { vdevice_index: "1" })],
        metric,
        "node",
        "gpu",
        allocation,
      ),
    ).toBeUndefined();
    expect(
      reading(
        [sample(40), sample(60, { vdevice_index: "1" })],
        metric,
        "node",
        "gpu",
        { ...allocation, vdevice: "1" },
      )?.value,
    ).toBe(60);
  });
  it("uses the newest duplicate scrape without summing", () => {
    expect(
      reading(
        [sample(40, {}, 20), sample(50)],
        metric,
        "node",
        "gpu",
        allocation,
      )?.value,
    ).toBe(50);
  });
  it("does not use whole-card memory for a replica", () => {
    expect(
      reading(
        [{ ...sample(40), metric: "neutree_accelerator_memory_used_bytes" }],
        metric,
        "node",
        "gpu",
        allocation,
      ),
    ).toBeUndefined();
  });
  it("excludes retained allocations on paused endpoints", () => {
    expect(
      gpuAllocations([
        {
          metadata: { name: "a", workspace: "w" },
          spec: { model: null },
          status: {
            phase: "Paused",
            resources: {
              replicas: [
                {
                  instance_id: "pod",
                  devices: [
                    {
                      uuid: "gpu",
                      node_id: "node",
                      product: "T4",
                      memory_mib: 100,
                      core_units: 100,
                    },
                  ],
                },
              ],
            },
          },
        },
      ]),
    ).toEqual([]);
  });
});

it("maps cache capacity and selects the newest L1 reading, including zero", () => {
  expect(
    nodeL1CacheByNode([{ name: "gpu-a", capacity_bytes: 8 * 1024 ** 3 }], []),
  ).toEqual({
    "gpu-a": { usedGiB: null, capacityGiB: 8 },
  });
  const metric = "neutree_cache_l1_memory_used_bytes";
  expect(
    nodeReading(
      [
        makeAcceleratorSample(metric, 0, { node: "gpu-a" }, 1040),
        makeAcceleratorSample(metric, 6 * 1024 ** 3, { node: "gpu-a" }, 1000),
      ],
      metric,
      "gpu-a",
    )?.value,
  ).toBe(0);
});

it("groups ownership per Endpoint and keeps the first eight sorted allocations", () => {
  const allocations = Array.from({ length: 10 }, (_, index) => ({
    ...allocation,
    endpoint: `endpoint-${index + 1}`,
    replica: `pod-${index + 1}`,
    instance: `pod-${index + 1}`,
    memoryMiB: index + 1,
    modelWeightsMiB: index + 1,
    kvCacheCapacityMiB: index + 1,
  }));
  const grouped = groupGpuAllocationsByEndpoint([
    ...allocations,
    {
      ...allocations[9],
      replica: "pod-10-second",
      instance: "pod-10-second",
      memoryMiB: 2,
    },
  ]);

  expect(grouped[0]).toMatchObject({
    endpoint: "endpoint-10",
    memoryMiB: 12,
  });

  const { visible, hidden, hiddenMemoryMiB } = splitGpuEndpointAllocations(
    grouped.flatMap((item) => item.allocations),
  );
  expect(visible).toHaveLength(8);
  expect(hidden.map((item) => item.endpoint)).toEqual([
    "endpoint-2",
    "endpoint-1",
  ]);
  expect(hiddenMemoryMiB).toBe(3);
});

it("keeps pointer and focus allocation sources independently", () => {
  const available = new Set(["default:a", "default:b"]);
  let interaction = emptyAllocationInteraction();

  interaction = enterAllocationInteraction(interaction, "focus", "default:a");
  expect(currentAllocationKey(interaction, available)).toBe("default:a");

  interaction = enterAllocationInteraction(interaction, "pointer", "default:b");
  expect(currentAllocationKey(interaction, available)).toBe("default:b");

  interaction = leaveAllocationInteraction(interaction, "pointer", "default:b");
  expect(currentAllocationKey(interaction, available)).toBe("default:a");

  interaction = enterAllocationInteraction(interaction, "pointer", "default:b");
  interaction = leaveAllocationInteraction(interaction, "focus", "default:a");
  expect(currentAllocationKey(interaction, available)).toBe("default:b");
});

it("discards an allocation interaction that is no longer visible", () => {
  let interaction = emptyAllocationInteraction();
  interaction = enterAllocationInteraction(interaction, "pointer", "default:b");
  interaction = enterAllocationInteraction(interaction, "focus", "default:a");
  interaction = retainAllocationInteraction(
    interaction,
    new Set(["default:b"]),
  );
  expect(interaction).toEqual({
    pointer: "default:b",
    focus: null,
    lastSource: "pointer",
  });

  interaction = emptyAllocationInteraction();
  interaction = enterAllocationInteraction(interaction, "focus", "default:a");
  interaction = retainAllocationInteraction(interaction, new Set());

  expect(interaction).toEqual({
    pointer: null,
    focus: null,
    lastSource: null,
  });
  expect(currentAllocationKey(interaction, new Set(["default:a"]))).toBeNull();
});

it.each([
  {
    name: "splits a known reservation",
    reservation: {
      memoryMiB: 100,
      modelWeightsMiB: 20,
      kvCacheCapacityMiB: 50,
    },
    expected: {
      known: true,
      weightsPct: 20,
      kvPct: 50,
      otherPct: 30,
      otherMiB: 30,
    },
  },
  {
    name: "caps weights and KV at the reservation",
    reservation: {
      memoryMiB: 100,
      modelWeightsMiB: 70,
      kvCacheCapacityMiB: 50,
    },
    expected: {
      known: true,
      weightsPct: 70,
      kvPct: 30,
      otherPct: 0,
      otherMiB: 0,
    },
  },
  {
    name: "keeps weights and counts the rest as other without L0 KV",
    reservation: {
      memoryMiB: 100,
      modelWeightsMiB: 20,
      kvCacheCapacityMiB: null,
    },
    expected: {
      known: true,
      weightsPct: 20,
      kvPct: 0,
      otherPct: 80,
      otherMiB: 80,
    },
  },
  {
    name: "leaves the split unknown without model weights",
    reservation: {
      memoryMiB: 100,
      modelWeightsMiB: null,
      kvCacheCapacityMiB: 50,
    },
    expected: {
      known: false,
      weightsPct: 0,
      kvPct: 0,
      otherPct: 0,
      otherMiB: null,
    },
  },
  {
    name: "has no percentages without a reservation",
    reservation: { memoryMiB: 0, modelWeightsMiB: 0, kvCacheCapacityMiB: 0 },
    expected: {
      known: false,
      weightsPct: 0,
      kvPct: 0,
      otherPct: 0,
      otherMiB: null,
    },
  },
])("allocationComposition $name", ({ reservation, expected }) => {
  expect(allocationComposition(reservation)).toEqual(expected);
});

it.each([
  { used: null, reserved: 10, expected: null },
  { used: 8, reserved: 10, expected: null },
  { used: 10, reserved: 10, expected: null },
  { used: 12.5, reserved: 10, expected: { overageMiB: 2.5, reservedPct: 80 } },
  { used: 5, reserved: 0, expected: null },
])(
  "reservationOverage of $used used / $reserved reserved",
  ({ used, reserved, expected }) => {
    expect(reservationOverage(used, reserved)).toEqual(expected);
  },
);

it.each([
  { overageMiB: 0, expected: null },
  { overageMiB: -1, expected: null },
  { overageMiB: 1, expected: "<0.1 GiB" },
  { overageMiB: 51, expected: "<0.1 GiB" },
  { overageMiB: 52, expected: "0.1 GiB" },
  { overageMiB: 1024, expected: "1.0 GiB" },
])(
  "formatReservationOverage of $overageMiB MiB -> $expected",
  ({ overageMiB, expected }) => {
    expect(formatReservationOverage(overageMiB)).toBe(expected);
  },
);

it.each([
  { ages: [], expected: null },
  { ages: [30, 90], expected: { seconds: 30, stale: false } },
  { ages: [32.265], expected: { seconds: 32, stale: false } },
  { ages: [2 * 3600 + 1], expected: { seconds: 2 * 3600 + 1, stale: true } },
])("sampleAge of samples aged $ages -> $expected", ({ ages, expected }) => {
  const now = 10_000_000;
  expect(
    sampleAge(now * 1000, [
      undefined,
      ...ages.map((age) => makeAcceleratorSample(metric, 0, {}, now - age)),
    ]),
  ).toEqual(expected);
});

it.each([
  { key: "nvlink", value: "1", shown: true },
  { key: "nvswitch", value: "0", shown: false },
  { key: "nvlink", value: "2", shown: null },
  { key: "pcie_generation", value: "5", shown: "Gen 5" },
  { key: "pcie_width", value: "16", shown: "x16" },
  { key: "pcie_width", value: "", shown: null },
  { key: "architecture", value: "Hopper", shown: "Hopper" },
  { key: "numa_node", value: "-1", shown: null },
  { key: "architecture", value: "unknown", shown: null },
])("hardwareValue $key=$value -> $shown", ({ key, value, shown }) => {
  expect(hardwareValue({ [key]: value }, key)).toBe(shown);
});

it.each<{
  product: string;
  hardware: Record<string, string>;
  expected: boolean;
}>([
  { product: "NVIDIA_L40S", hardware: {}, expected: true },
  { product: "T4", hardware: {}, expected: true },
  { product: "Unknown", hardware: { cuda_capability: "8.9" }, expected: true },
  { product: "AMD_MI300X", hardware: {}, expected: false },
])(
  "isNvidiaAccelerator $product -> $expected",
  ({ product, hardware, expected }) => {
    expect(isNvidiaAccelerator(product, hardware)).toBe(expected);
  },
);

it.each([
  {
    product: "NVIDIA_L40S",
    expected: ["architecture", "nvlink", "nvswitch", "numa_node"],
  },
  {
    product: "Custom_NPU",
    expected: ["architecture", "numa_node", "custom_link"],
  },
  {
    product: "AMD_MI300X",
    expected: ["architecture", "numa_node"],
  },
])("visibleHardwareFields for $product", ({ product, expected }) => {
  expect(
    visibleHardwareFields(
      ["architecture", "nvlink", "nvswitch", "numa_node"],
      [
        {
          key: "custom_link",
          label: "Custom link",
          when: ({ product: p }) => p.startsWith("Custom_"),
        },
      ],
      product,
    ),
  ).toEqual(expected);
});

it.each([
  {
    onCard: 2,
    total: 4,
    vdevice: undefined,
    expected: { kind: "ofTotal", onCard: 2, total: 4 },
  },
  {
    onCard: 1,
    total: 3,
    vdevice: "1",
    expected: { kind: "ofTotal", onCard: 1, total: 3 },
  },
  {
    onCard: 2,
    total: undefined,
    vdevice: undefined,
    expected: { kind: "count", count: 2 },
  },
  {
    onCard: 1,
    total: 1,
    vdevice: "1",
    expected: { kind: "vgpu", vdevice: "1" },
  },
  { onCard: 1, total: 1, vdevice: undefined, expected: null },
])(
  "replicaSummary of $onCard on card of $total",
  ({ onCard, total, vdevice, expected }) => {
    const [group] = groupGpuAllocationsByEndpoint(
      Array.from({ length: onCard }, (_, index) => ({
        ...allocation,
        replica: `pod-${index}`,
        instance: `pod-${index}`,
        vdevice,
        endpointReplicas: total,
      })),
    );
    expect(replicaSummary(group)).toEqual(expected);
  },
);

it("sums each replica's actual usage for one Endpoint on a shared GPU", () => {
  const grouped = groupGpuAllocationsByEndpoint([
    { ...allocation, replica: "pod-a", instance: "pod-a" },
    { ...allocation, replica: "pod-b", instance: "pod-b" },
  ])[0];
  const samples = [
    sample(2 * 1024 ** 3, { replica: "pod-a", instance_id: "pod-a" }),
    sample(3 * 1024 ** 3, { replica: "pod-b", instance_id: "pod-b" }),
  ];

  expect(endpointAllocationUsedMiB(samples, grouped)).toBe(5 * 1024);
  expect(endpointAllocationUsedMiB(samples.slice(0, 1), grouped)).toBeNull();
});

it("totals the replicas that report usage and keeps the others unknown", () => {
  const [group] = groupGpuAllocationsByEndpoint([
    { ...allocation, replica: "pod-a", instance: "pod-a" },
    { ...allocation, replica: "pod-b", instance: "pod-b" },
  ]);
  const usage = replicaUsage(
    [sample(2 * 1024 ** 3, { replica: "pod-a", instance_id: "pod-a" })],
    group,
  );

  expect(usage.rows.map((row) => row.usedMiB)).toEqual([2048, null]);
  expect(usage.usedMiB).toBe(2048);
  expect(replicaUsage([], group).usedMiB).toBeNull();
});

it("infers device memory and peak utilization from every Endpoint allocation", () => {
  const readbacks = [
    { ...allocation, replica: "pod-a", instance: "pod-a" },
    { ...allocation, replica: "pod-b", instance: "pod-b" },
  ];
  const samples = [
    sample(2 * 1024 ** 3, {
      replica: "pod-a",
      instance_id: "pod-a",
      vdevice_index: "0",
    }),
    sample(3 * 1024 ** 3, {
      replica: "pod-b",
      instance_id: "pod-b",
      vdevice_index: "1",
    }),
    {
      ...sample(0.4, {
        replica: "pod-a",
        instance_id: "pod-a",
        vdevice_index: "0",
      }),
      metric: "neutree_endpoint_replica_accelerator_utilization_ratio",
    },
    {
      ...sample(0.75, {
        replica: "pod-b",
        instance_id: "pod-b",
        vdevice_index: "1",
      }),
      metric: "neutree_endpoint_replica_accelerator_utilization_ratio",
    },
  ];

  expect(allocationFallbackReadings(samples, readbacks)).toMatchObject({
    memoryUsedMiB: 5 * 1024,
    utilization: { value: 0.75 },
  });
  expect(
    allocationFallbackReadings(samples.slice(0, 3), readbacks),
  ).toMatchObject({
    memoryUsedMiB: 5 * 1024,
    utilization: undefined,
  });
  expect(
    allocationFallbackReadings(samples.slice(0, 1), readbacks),
  ).toMatchObject({
    memoryUsedMiB: null,
    utilization: undefined,
  });
});

describe("deviceReadings", () => {
  const gpu = {
    node: "node",
    uuid: "gpu",
    index: 0,
    product: "T4",
    totalMiB: 1024,
    allocatedMiB: 100,
  };
  const gib = 1024 ** 3;
  const device = (name: string, value: number) =>
    makeAcceleratorSample(`neutree_accelerator_${name}`, value);
  const endpoint = (name: string, value: number) => ({
    ...sample(value),
    metric: `neutree_endpoint_replica_accelerator_${name}`,
  });

  it.each([
    {
      name: "the device gauge when it covers its Endpoints",
      samples: [
        device("memory_used_bytes", 3 * gib),
        endpoint("memory_used_bytes", 2 * gib),
      ],
      actual: 3 * 1024,
    },
    {
      name: "the Endpoint sum when the device gauge reads lower",
      samples: [
        device("memory_used_bytes", 1 * gib),
        endpoint("memory_used_bytes", 2 * gib),
      ],
      actual: 2 * 1024,
    },
    {
      name: "the Endpoint sum when the device gauge is missing",
      samples: [endpoint("memory_used_bytes", 2 * gib)],
      actual: 2 * 1024,
    },
    {
      name: "the device gauge when no Endpoint reports",
      samples: [device("memory_used_bytes", 3 * gib)],
      actual: 3 * 1024,
    },
    { name: "nothing without either reading", samples: [], actual: null },
  ])("uses $name", ({ samples, actual }) => {
    expect(deviceReadings(gpu, samples, undefined, [allocation]).actual).toBe(
      actual,
    );
  });

  it("takes utilization from the same source as the memory reading", () => {
    const samples = [
      device("memory_used_bytes", 1 * gib),
      device("utilization_ratio", 0.2),
      endpoint("memory_used_bytes", 2 * gib),
      endpoint("utilization_ratio", 0.6),
    ];
    expect(
      deviceReadings(gpu, samples, undefined, [allocation]).utilization?.value,
    ).toBe(0.6);
    expect(
      deviceReadings(gpu, samples.slice(1), undefined, []).utilization?.value,
    ).toBe(0.2);
  });

  it("reads a replica only from its own gauge", () => {
    const samples = [endpoint("memory_used_bytes", 2 * gib)];
    expect(deviceReadings(gpu, samples, allocation, [allocation]).actual).toBe(
      2 * 1024,
    );
    expect(deviceReadings(gpu, [], allocation, [allocation]).actual).toBeNull();
  });
});

describe("actualUsageMarkerState", () => {
  it.each([
    { used: 0, allocated: null, expected: "hidden" },
    { used: 0, allocated: 0, expected: "hidden" },
    { used: 8, allocated: null, expected: "within-reserved" },
    { used: 8, allocated: 8, expected: "within-reserved" },
    { used: 9, allocated: 8, expected: "over-reserved" },
    { used: 9, allocated: -1, expected: "within-reserved" },
  ] as const)(
    "reads $used MiB against $allocated MiB reserved as $expected",
    ({ used, allocated, expected }) => {
      expect(actualUsageMarkerState(used, allocated)).toBe(expected);
    },
  );
});
