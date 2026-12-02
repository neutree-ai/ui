import { describe, expect, it } from "vitest";
import {
  FULL_T4,
  makeGpuDevice,
  makeNodeResources,
  makeResourceInfo,
  vgpuProduct,
} from "@/foundation/testing/resource-builders";
import type { NodeResourceStatus } from "@/foundation/types/resource-types";
import {
  addBackEndpointDeviceAllocationsToNodeResources,
  buildGpuCardResourceRows,
  buildGpuDeviceResourceRows,
  buildNodePhysicalGpuResourceRows,
  calculateGpuPlacementCapacity,
  calculatePhysicalCardUsageForRequest,
  calculateVgpuCardCapacity,
  calculateVgpuMemoryBoundaryMiB,
  calculateVgpuPhysicalCardUsage,
  countFullCardAvailableDevicesByProduct,
  countPhysicalDevicesByProduct,
  filterGpuDeviceResourceRows,
  sumMatchingDeviceAvailableResources,
} from "./gpu-device-resources";

it("credits each replica's observed CPU and memory without assuming identical reservations", () => {
  const nodes = {
    "node-a": {
      allocatable: makeResourceInfo(16, 64),
      available: makeResourceInfo(4, 16),
      devices: [],
    },
  };
  const replicas = [
    { instance_id: "a", node_id: "node-a", cpu_cores: 1.5, memory_gib: 2 },
    { instance_id: "b", node_id: "node-a", cpu_cores: 0, memory_gib: 3 },
    { instance_id: "c", node_id: "node-a" },
  ];
  const result = addBackEndpointDeviceAllocationsToNodeResources(nodes, {
    replicas,
  });
  expect(result?.["node-a"].available).toEqual(makeResourceInfo(5.5, 21));
  expect(nodes["node-a"].available).toEqual(makeResourceInfo(4, 16));
});

const nodeResources: Record<string, NodeResourceStatus> = {
  "node-a": {
    allocatable: makeResourceInfo(16, 64, {
      "Tesla-T4": vgpuProduct(1, 15360, 100),
    }),
    available: makeResourceInfo(12, 48, {
      "Tesla-T4": vgpuProduct(1, 7680, 50),
    }),
    devices: [
      makeGpuDevice("GPU-11111111-2222-3333-4444-555555555555", {
        memory_mib: 7680,
        core_units: 50,
      }),
    ],
  },
  "node-b": {
    allocatable: makeResourceInfo(16, 64, { "Tesla-A10": 1 }),
    available: makeResourceInfo(12, 48, { "Tesla-A10": 1 }),
    devices: [
      makeGpuDevice(
        "GPU-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
        { memory_mib: 12288, core_units: 75 },
        {
          product: "Tesla-A10",
          health: false,
          allocatable: { memory_mib: 24576, core_units: 100 },
        },
      ),
    ],
  },
};

describe("gpu device resource helpers", () => {
  /** One node with a single T4 whose 100 MiB / 100 core pool is all free. */
  const placementNode = (
    uuid: string,
    {
      availableCpu = 8,
      availableMemory = 32,
    }: { availableCpu?: number; availableMemory?: number } = {},
  ): NodeResourceStatus => {
    const pool = () =>
      makeResourceInfo(availableCpu, availableMemory, {
        "Tesla-T4": vgpuProduct(1, 100, 100),
      });
    const card = { memory_mib: 100, core_units: 100 };
    return {
      allocatable: pool(),
      available: pool(),
      devices: [makeGpuDevice(uuid, card, { allocatable: { ...card } })],
    };
  };

  const placementAccelerator = {
    type: "nvidia_gpu",
    product: "Tesla-T4",
  };

  const placementDevice = (
    uuid: string,
    availableMemoryMiB: number,
    availableCoreUnits: number,
    totalMemoryMiB = 15360,
  ) =>
    makeGpuDevice(
      uuid,
      { memory_mib: availableMemoryMiB, core_units: availableCoreUnits },
      { allocatable: { memory_mib: totalMemoryMiB, core_units: 100 } },
    );

  const placementNodeWithDevices = (
    devices: NodeResourceStatus["devices"],
    availableCpu = 16,
    availableMemory = 64,
  ) =>
    makeNodeResources({
      allocatable: makeResourceInfo(32, 128),
      available: makeResourceInfo(availableCpu, availableMemory),
      devices,
    });

  it("keeps every multi-card replica on one node", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNode("GPU-a"),
        "node-b": placementNode("GPU-b"),
      },
      {
        allocationMode: "full",
        gpuPerReplica: 2,
        replicaCount: 1,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.gpu).toBe("fail");
    expect(result.overall).toBe("fail");
    expect(result.maxPlaceableReplicas).toBe(0);
  });

  it("can distribute homogeneous replicas across nodes", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNode("GPU-a"),
        "node-b": placementNode("GPU-b"),
      },
      {
        allocationMode: "full",
        gpuPerReplica: 1,
        replicaCount: 2,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.gpu).toBe("pass");
    expect(result.overall).toBe("pass");
    expect(result.maxPlaceableReplicas).toBe(2);
  });

  it("reuses vGPU residual memory and core across replicas", () => {
    const result = calculateGpuPlacementCapacity(
      { "node-a": placementNode("GPU-a") },
      {
        allocationMode: "vgpu",
        gpuPerReplica: 1,
        replicaCount: 2,
        memoryMiBPerCard: 40,
        coreUnitsPerCard: 40,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.gpu).toBe("pass");
    expect(result.maxPlaceableReplicas).toBe(2);

    const overCapacity = calculateGpuPlacementCapacity(
      { "node-a": placementNode("GPU-a") },
      {
        allocationMode: "vgpu",
        gpuPerReplica: 1,
        replicaCount: 3,
        memoryMiBPerCard: 40,
        coreUnitsPerCard: 40,
        selectedAccelerator: placementAccelerator,
      },
    );
    expect(overCapacity.gpu).toBe("fail");
    expect(overCapacity.maxPlaceableReplicas).toBe(2);
  });

  it("distributes vGPU replicas across nodes when capacity allows", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-a", 15360, 100),
        ]),
        "node-b": placementNodeWithDevices([
          placementDevice("GPU-b", 15360, 100),
        ]),
      },
      {
        allocationMode: "vgpu",
        gpuPerReplica: 1,
        memoryMiBPerCard: 4096,
        coreUnitsPerCard: 100,
        replicaCount: 2,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.canAllocate).toBe(true);
    expect(result.satisfyingDeviceCount).toBe(2);
  });

  it("blocks vGPU replicas when a card cannot be reused for the full core request", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-a", 8192, 100),
        ]),
      },
      {
        allocationMode: "vgpu",
        gpuPerReplica: 1,
        memoryMiBPerCard: 4096,
        coreUnitsPerCard: 100,
        replicaCount: 2,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.canAllocate).toBe(false);
    expect(result.maxCardsPerReplica).toBe(0);
  });

  it("requires different physical cards within one multi-card vGPU replica", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-a", 15360, 100),
        ]),
      },
      {
        allocationMode: "vgpu",
        gpuPerReplica: 2,
        memoryMiBPerCard: 4096,
        coreUnitsPerCard: 50,
        replicaCount: 1,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.canAllocate).toBe(false);
    expect(result.maxPlaceableReplicas).toBe(0);
    expect(result.maxCardsPerReplica).toBe(1);
  });

  it("reuses a 48 GiB vGPU card across replicas until its residual is exhausted", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-a", 49152, 100, 49152),
          placementDevice("GPU-b", 16384, 100, 49152),
          placementDevice("GPU-c", 16384, 100, 49152),
        ]),
      },
      {
        allocationMode: "vgpu",
        gpuPerReplica: 1,
        replicaCount: 2,
        memoryMiBPerCard: 17 * 1024,
        coreUnitsPerCard: 0,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.matchingDeviceCount).toBe(3);
    expect(result.satisfyingDeviceCount).toBe(1);
    expect(result.totalAvailableMemoryMiB).toBe(81920);
    expect(result.gpu).toBe("pass");
    expect(result.maxGpuPlaceableReplicas).toBe(2);
    expect(result.maxPlaceableReplicas).toBe(2);

    const overCapacity = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-a", 49152, 100, 49152),
          placementDevice("GPU-b", 16384, 100, 49152),
          placementDevice("GPU-c", 16384, 100, 49152),
        ]),
      },
      {
        allocationMode: "vgpu",
        gpuPerReplica: 1,
        replicaCount: 3,
        memoryMiBPerCard: 17 * 1024,
        coreUnitsPerCard: 0,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(overCapacity.gpu).toBe("fail");
    expect(overCapacity.maxGpuPlaceableReplicas).toBe(2);
    expect(overCapacity.maxPlaceableReplicas).toBe(2);
  });

  it("reuses a fractional physical card only while its residual fits", () => {
    const result = calculateGpuPlacementCapacity(
      { "node-a": placementNode("GPU-a") },
      {
        allocationMode: "fractional",
        gpuPerReplica: 0.5,
        replicaCount: 2,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.gpu).toBe("pass");
    expect(result.maxPlaceableReplicas).toBe(2);

    const overCapacity = calculateGpuPlacementCapacity(
      { "node-a": placementNode("GPU-a") },
      {
        allocationMode: "fractional",
        gpuPerReplica: 0.5,
        replicaCount: 3,
        selectedAccelerator: placementAccelerator,
      },
    );
    expect(overCapacity.gpu).toBe("fail");
  });

  it("uses core-only requirements for fractional placement", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-core-only", 0, 100),
        ]),
      },
      {
        allocationMode: "fractional",
        gpuPerReplica: 0.5,
        replicaCount: 2,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.gpu).toBe("pass");
    expect(result.satisfyingDeviceCount).toBe(1);
    expect(result.maxPlaceableReplicas).toBe(2);
  });

  it("rejects a fractional request when no physical card has enough residual core", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-a", 15360, 49),
        ]),
      },
      {
        allocationMode: "fractional",
        gpuPerReplica: 0.5,
        replicaCount: 1,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.canAllocate).toBe(false);
    expect(result.satisfyingDeviceCount).toBe(0);
  });

  it("does not merge fractional core fragments from different cards", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-a", 15360, 49),
          placementDevice("GPU-b", 15360, 49),
        ]),
      },
      {
        allocationMode: "fractional",
        gpuPerReplica: 0.5,
        replicaCount: 1,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.gpu).toBe("fail");
    expect(result.maxPlaceableReplicas).toBe(0);
  });

  it("rejects multi-card fractional input on static clusters", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-a", 15360, 100),
        ]),
      },
      {
        allocationMode: "fractional",
        gpuPerReplica: 1.5,
        replicaCount: 1,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.canAllocate).toBe(false);
    expect(result.requestedCardsPerReplica).toBe(0);
  });

  it("separates GPU capacity from node CPU placement", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNode("GPU-a", {
          availableCpu: 1,
          availableMemory: 8,
        }),
        "node-b": placementNode("GPU-b", {
          availableCpu: 1,
          availableMemory: 8,
        }),
        "node-c": placementNode("GPU-c", {
          availableCpu: 1,
          availableMemory: 8,
        }),
      },
      {
        allocationMode: "full",
        gpuPerReplica: 1,
        replicaCount: 2,
        cpuPerReplica: 1.5,
        memoryPerReplica: 1,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.cpu).toBe("pass");
    expect(result.gpu).toBe("pass");
    expect(result.cpuPlacement).toBe("fail");
    expect(result.overall).toBe("fail");
    expect(result.maxGpuPlaceableReplicas).toBe(3);
    expect(result.maxPlaceableReplicas).toBe(0);
  });

  it("separates node memory placement from aggregate memory capacity", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNode("GPU-a", {
          availableCpu: 8,
          availableMemory: 2,
        }),
        "node-b": placementNode("GPU-b", {
          availableCpu: 8,
          availableMemory: 2,
        }),
        "node-c": placementNode("GPU-c", {
          availableCpu: 8,
          availableMemory: 2,
        }),
      },
      {
        allocationMode: "full",
        gpuPerReplica: 1,
        replicaCount: 2,
        cpuPerReplica: 1,
        memoryPerReplica: 3,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.gpu).toBe("pass");
    expect(result.memory).toBe("pass");
    expect(result.memoryPlacement).toBe("fail");
    expect(result.overall).toBe("fail");
  });

  it("identifies a combined node CPU and memory placement constraint", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNode("GPU-a", {
          availableCpu: 8,
          availableMemory: 1,
        }),
        "node-b": placementNode("GPU-b", {
          availableCpu: 1,
          availableMemory: 8,
        }),
      },
      {
        allocationMode: "full",
        gpuPerReplica: 1,
        replicaCount: 1,
        cpuPerReplica: 4,
        memoryPerReplica: 4,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.gpu).toBe("pass");
    expect(result.cpu).toBe("pass");
    expect(result.memory).toBe("pass");
    expect(result.cpuPlacement).toBe("pass");
    expect(result.memoryPlacement).toBe("pass");
    expect(result.overall).toBe("fail");
  });

  it("requires CPU and memory to fit each replica on its GPU node", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices(
          [placementDevice("GPU-a", 8192, 100)],
          2,
          64,
        ),
        "node-b": placementNodeWithDevices(
          [placementDevice("GPU-b", 8192, 100)],
          2,
          64,
        ),
      },
      {
        allocationMode: "vgpu",
        gpuPerReplica: 1,
        cpuPerReplica: 8,
        memoryPerReplica: 16,
        memoryMiBPerCard: 4096,
        coreUnitsPerCard: 100,
        replicaCount: 2,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.canAllocate).toBe(false);
    expect(result.canAllocateCpu).toBe(false);
  });

  it("reports the largest placeable card count for one replica", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-a", 8192, 100),
          placementDevice("GPU-b", 8192, 100),
        ]),
        "node-b": placementNodeWithDevices([
          placementDevice("GPU-c", 8192, 100),
        ]),
      },
      {
        allocationMode: "vgpu",
        gpuPerReplica: 2,
        memoryMiBPerCard: 4096,
        coreUnitsPerCard: 100,
        replicaCount: 1,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.canAllocate).toBe(true);
    expect(result.maxCardsPerReplica).toBe(2);
  });

  it("reports the largest full-card set available on one node", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-a", 15360, 100),
        ]),
        "node-b": placementNodeWithDevices([
          placementDevice("GPU-b", 15360, 100),
        ]),
      },
      {
        allocationMode: "full",
        gpuPerReplica: 2,
        replicaCount: 1,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.gpu).toBe("fail");
    expect(result.maxFullGpuCardsPerNode).toBe(1);
  });

  it("excludes unhealthy and mismatched devices", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-healthy", 8192, 100),
          {
            ...placementDevice("GPU-unhealthy", 8192, 100),
            health: false,
          },
          {
            ...placementDevice("GPU-other-product", 8192, 100),
            product: "NVIDIA-L20",
          },
        ]),
      },
      {
        allocationMode: "vgpu",
        gpuPerReplica: 1,
        memoryMiBPerCard: 4096,
        coreUnitsPerCard: 100,
        replicaCount: 1,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.canAllocate).toBe(true);
    expect(result.matchingDeviceCount).toBe(1);
  });

  it("fails when a present node has no usable resource data", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": {
          allocatable: null,
          available: null,
          devices: null,
        },
      },
      {
        allocationMode: "vgpu",
        gpuPerReplica: 1,
        replicaCount: 1,
        memoryMiBPerCard: 40,
        coreUnitsPerCard: 40,
        selectedAccelerator: placementAccelerator,
      },
    );

    expect(result.gpu).toBe("fail");
    expect(result.cpu).toBe("pass");
    expect(result.memory).toBe("pass");
    expect(result.overall).toBe("fail");
    expect(result.maxPlaceableReplicas).toBe(0);
  });

  it.each([undefined, null, {}])(
    "reports unknown for an absent or empty node snapshot (%j)",
    (nodes) => {
      const result = calculateGpuPlacementCapacity(nodes, {
        allocationMode: "vgpu",
        gpuPerReplica: 1,
        replicaCount: 1,
        memoryMiBPerCard: 40,
        coreUnitsPerCard: 40,
        selectedAccelerator: placementAccelerator,
      });

      expect(result.overall).toBe("unknown");
    },
  );

  it("places CPU-only replicas independently on nodes", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": {
          allocatable: makeResourceInfo(16, 64),
          available: makeResourceInfo(10, 32),
          devices: [],
        },
        "node-b": {
          allocatable: makeResourceInfo(16, 64),
          available: makeResourceInfo(10, 32),
          devices: [],
        },
      },
      {
        allocationMode: "full",
        gpuPerReplica: 0,
        cpuPerReplica: 6,
        memoryPerReplica: 8,
        replicaCount: 2,
      },
    );

    expect(result.overall).toBe("pass");
    expect(result.maxPlaceableReplicas).toBe(2);
  });

  it.each([
    { cpu: 0, memory: 0, replicas: 1, pass: true },
    { cpu: 0, memory: 0, replicas: 2, pass: false },
    { cpu: 1, memory: 0, replicas: 1, pass: false },
    { cpu: 0, memory: 1, replicas: 1, pass: false },
  ])(
    "checks GPU with missing node pools and CPU $cpu / memory $memory",
    ({ cpu, memory, replicas, pass }) => {
      const result = calculateGpuPlacementCapacity(
        {
          "node-a": makeNodeResources({
            devices: placementNode("GPU-a").devices,
          }),
        },
        {
          allocationMode: "full",
          gpuPerReplica: 1,
          cpuPerReplica: cpu,
          memoryPerReplica: memory,
          replicaCount: replicas,
          selectedAccelerator: placementAccelerator,
        },
      );
      expect(result.overall).toBe(pass ? "pass" : "fail");
    },
  );

  it.each([
    { available: 0.3, cpu: 0.1, replicas: 3, pass: true },
    { available: 0.3, cpu: 0.1, replicas: 4, pass: false },
    { available: 1024, cpu: 1, replicas: 300, pass: true },
    { available: 0, cpu: 0, replicas: 300, pass: true },
  ])(
    "places $replicas CPU-only replicas at CPU $cpu with $available available",
    ({ available, cpu, replicas, pass }) => {
      const result = calculateGpuPlacementCapacity(
        {
          "node-a": makeNodeResources({
            available: makeResourceInfo(available, 0),
          }),
        },
        {
          allocationMode: "full",
          gpuPerReplica: 0,
          cpuPerReplica: cpu,
          memoryPerReplica: 0,
          replicaCount: replicas,
        },
      );
      expect(result.overall).toBe(pass ? "pass" : "fail");
    },
  );

  it("does not combine CPU and memory from different nodes for one CPU-only replica", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": makeNodeResources({ available: makeResourceInfo(8, 1) }),
        "node-b": makeNodeResources({ available: makeResourceInfo(1, 8) }),
      },
      {
        allocationMode: "full",
        gpuPerReplica: 0,
        cpuPerReplica: 4,
        memoryPerReplica: 4,
      },
    );
    expect(result.overall).toBe("fail");
  });

  it.each([1, 2])(
    "ignores missing CPU-node device fields for $gpu GPU(s) per replica",
    (gpu) => {
      const result = calculateGpuPlacementCapacity(
        {
          "gpu-a": placementNode("GPU-a"),
          "gpu-b": placementNode("GPU-b"),
          "cpu-node": makeNodeResources({
            available: makeResourceInfo(100, 100),
          }),
        },
        {
          allocationMode: "full",
          gpuPerReplica: gpu,
          selectedAccelerator: placementAccelerator,
        },
      );
      expect(result.overall).toBe(gpu === 1 ? "pass" : "fail");
    },
  );

  it.each([
    { core: 30, replicas: 3, pass: true },
    { core: 29, replicas: 3, pass: false },
  ])(
    "packs fractional replicas with $core core units without losing capacity",
    ({ core, replicas, pass }) => {
      const result = calculateGpuPlacementCapacity(
        {
          "node-a": placementNodeWithDevices([
            placementDevice("GPU-a", 100, core, 100),
          ]),
        },
        {
          allocationMode: "fractional",
          gpuPerReplica: 0.1,
          replicaCount: replicas,
          selectedAccelerator: placementAccelerator,
        },
      );
      expect(result.overall).toBe(pass ? "pass" : "fail");
    },
  );

  it.each([
    { available: 8192, replicas: 1, pass: true },
    { available: 8191, replicas: 1, pass: true },
    { available: 8140, replicas: 1, pass: false },
    { available: 16383, replicas: 2, pass: true },
  ])(
    "applies displayed GiB vGPU memory tolerance during placement ($available MiB)",
    ({ available, replicas, pass }) => {
      const result = calculateGpuPlacementCapacity(
        {
          "node-a": placementNodeWithDevices([
            placementDevice("GPU-a", available, 100, 16384),
          ]),
        },
        {
          allocationMode: "vgpu",
          gpuPerReplica: 1,
          memoryMiBPerCard: 8192,
          coreUnitsPerCard: 0,
          replicaCount: replicas,
          selectedAccelerator: placementAccelerator,
        },
      );
      expect(result.overall).toBe(pass ? "pass" : "fail");
    },
  );

  it.each([
    { available: 1.5, replicas: 3, pass: true },
    { available: 1.499, replicas: 3, pass: false },
  ])(
    "checks memory boundaries independently of CPU ($available GiB)",
    ({ available, replicas, pass }) => {
      const result = calculateGpuPlacementCapacity(
        {
          "node-a": makeNodeResources({
            available: makeResourceInfo(0, available),
          }),
        },
        {
          allocationMode: "full",
          gpuPerReplica: 0,
          cpuPerReplica: 0,
          memoryPerReplica: 0.5,
          replicaCount: replicas,
        },
      );
      expect(result.overall).toBe(pass ? "pass" : "fail");
    },
  );

  it("keeps proven GPU capacity usable when the node search reaches its replica limit", () => {
    const result = calculateGpuPlacementCapacity(
      {
        "node-a": placementNodeWithDevices([
          placementDevice("GPU-a", 4096, 100, 4096),
        ]),
      },
      {
        allocationMode: "vgpu",
        gpuPerReplica: 1,
        memoryMiBPerCard: 1,
        coreUnitsPerCard: 0,
        replicaCount: 1,
        selectedAccelerator: placementAccelerator,
      },
    );
    expect(result.overall).toBe("pass");
    expect(result.maxGpuPlaceableReplicas).toBeGreaterThanOrEqual(1);
  });

  it("derives capped add-back snapshots without mutating or accumulating source allocations", () => {
    const nodes = {
      "node-a": makeNodeResources({
        allocatable: makeResourceInfo(8, 16),
        available: makeResourceInfo(7, 15),
        devices: [
          makeGpuDevice("GPU-a", { memory_mib: 15000, core_units: 90 }),
        ],
      }),
    };
    const allocation = {
      instance_id: "replica-a",
      node_id: "node-a",
      cpu_cores: 4,
      memory_gib: 8,
      devices: [
        {
          node_id: "node-a",
          uuid: "GPU-a",
          product: "Tesla-T4",
          memory_mib: 1024,
          core_units: 20,
        },
      ],
    };
    const status = {
      replicas: [
        allocation,
        {
          ...allocation,
          instance_id: "outside",
          node_id: "node-outside",
          devices: [],
        },
      ],
    };
    const before = structuredClone({ nodes, status });
    const derive = () =>
      addBackEndpointDeviceAllocationsToNodeResources(nodes, status);
    const restored = derive();
    expect(derive()).toEqual(restored);
    expect({ nodes, status }).toEqual(before);
    expect(Object.keys(restored ?? {})).toEqual(["node-a"]);
    expect(restored?.["node-a"].available).toEqual(makeResourceInfo(8, 16));
    expect(restored?.["node-a"].devices?.[0].available).toEqual(FULL_T4);
  });

  it("adds back endpoint CPU and memory for each observed replica node", () => {
    const result = addBackEndpointDeviceAllocationsToNodeResources(
      {
        "node-a": {
          allocatable: makeResourceInfo(16, 64),
          available: makeResourceInfo(4, 16),
          devices: [],
        },
        "node-b": {
          allocatable: makeResourceInfo(16, 64),
          available: makeResourceInfo(8, 32),
          devices: [],
        },
      },
      {
        replicas: [
          {
            instance_id: "replica-a",
            node_id: "node-a",
            cpu_cores: 4,
            memory_gib: 16,
            devices: [],
          },
          {
            instance_id: "replica-b",
            node_id: "node-b",
            cpu_cores: 4,
            memory_gib: 16,
            devices: [],
          },
        ],
      },
    );

    expect(result?.["node-a"]?.available?.cpu).toBe(8);
    expect(result?.["node-a"]?.available?.memory).toBe(32);
    expect(result?.["node-b"]?.available?.cpu).toBe(12);
    expect(result?.["node-b"]?.available?.memory).toBe(48);
  });

  it("adds back node resources from every replica with known node data", () => {
    const result = addBackEndpointDeviceAllocationsToNodeResources(
      {
        "node-a": {
          allocatable: makeResourceInfo(16, 64),
          available: makeResourceInfo(4, 16),
          devices: [],
        },
      },
      {
        replicas: [
          {
            instance_id: "replica-a",
            node_id: "node-a",
            cpu_cores: 4,
            memory_gib: 16,
            devices: [],
          },
        ],
      },
    );

    expect(result?.["node-a"]?.available?.cpu).toBe(8);
    expect(result?.["node-a"]?.available?.memory).toBe(32);
  });

  it("adds back node resources for replicas with known node data", () => {
    const result = addBackEndpointDeviceAllocationsToNodeResources(
      {
        "node-a": {
          allocatable: makeResourceInfo(16, 64),
          available: makeResourceInfo(4, 16),
          devices: [],
        },
      },
      {
        replicas: [
          {
            instance_id: "replica-a",
            node_id: "node-a",
            cpu_cores: 4,
            memory_gib: 16,
            devices: [],
          },
          {
            instance_id: "replica-b",
            node_id: null,
            cpu_cores: 4,
            memory_gib: 16,
            devices: [],
          },
        ],
      },
    );

    expect(result?.["node-a"]?.available?.cpu).toBe(8);
    expect(result?.["node-a"]?.available?.memory).toBe(32);
  });

  it("uses device node ids when replica node ids are omitted", () => {
    const result = addBackEndpointDeviceAllocationsToNodeResources(
      {
        "node-a": {
          allocatable: makeResourceInfo(16, 64),
          available: makeResourceInfo(4, 16),
          devices: [],
        },
      },
      {
        replicas: [
          {
            instance_id: "replica-a",
            cpu_cores: 4,
            memory_gib: 16,
            devices: [
              {
                uuid: "GPU-a",
                product: "Tesla-T4",
                memory_mib: 4096,
                core_units: 50,
                node_id: "node-a",
              },
            ],
          },
        ],
      },
    );

    expect(result?.["node-a"]?.available?.cpu).toBe(8);
    expect(result?.["node-a"]?.available?.memory).toBe(32);
  });

  it("adds current endpoint device allocations back to matching node devices", () => {
    const result = addBackEndpointDeviceAllocationsToNodeResources(
      {
        "node-a": makeNodeResources({
          devices: [
            makeGpuDevice("GPU-current", { memory_mib: 7680, core_units: 50 }),
            makeGpuDevice("GPU-other"),
          ],
        }),
      },
      {
        replicas: [
          {
            instance_id: "endpoint-a",
            node_id: "node-a",
            devices: [
              {
                uuid: "GPU-current",
                product: "Tesla-T4",
                memory_mib: 8192,
                core_units: 60,
                node_id: "node-a",
              },
            ],
          },
        ],
      },
      { type: "nvidia_gpu", product: "Tesla-T4" },
    );

    expect(result?.["node-a"]?.devices?.[0]?.available).toEqual({
      memory_mib: 15360,
      core_units: 100,
    });
    expect(result?.["node-a"]?.devices?.[1]?.available).toEqual({
      memory_mib: 15360,
      core_units: 100,
    });
  });

  it.each([
    { memory: 100, core: 100 - 5e-7, health: true, count: 1 },
    { memory: 100 - 5e-7, core: 100, health: true, count: 1 },
    { memory: 100, core: 99.999, health: true, count: 0 },
    { memory: 99, core: 100, health: true, count: 0 },
    { memory: 100, core: 100, health: false, count: 0 },
    { memory: 100, core: null, health: true, count: 0 },
  ])(
    "aligns full-card counts with placement at $memory MiB / $core core (healthy: $health)",
    ({ memory, core, health, count }) => {
      const nodes = {
        "node-a": makeNodeResources({
          devices: [
            makeGpuDevice(
              "GPU-a",
              core === null ? null : { memory_mib: memory, core_units: core },
              {
                health,
                allocatable: { memory_mib: 100, core_units: 100 },
              },
            ),
          ],
        }),
      };
      expect(
        calculateGpuPlacementCapacity(nodes, {
          allocationMode: "full",
          gpuPerReplica: 1,
          selectedAccelerator: placementAccelerator,
        }).gpu,
      ).toBe(count ? "pass" : "fail");
      expect(
        calculatePhysicalCardUsageForRequest(nodes, {
          allocationMode: "full",
          requestedPerReplica: 1,
          replicaCount: 1,
          selectedAccelerator: placementAccelerator,
        }).available,
      ).toBe(count);
      expect(
        countFullCardAvailableDevicesByProduct(nodes).get(
          placementAccelerator.product,
        ),
      ).toBe(count);
      expect(buildGpuDeviceResourceRows(nodes)[0].fullFree).toBe(
        Boolean(count),
      );
    },
  );

  it("calculates fractional GPU card usage from per-card core units", () => {
    expect(
      calculatePhysicalCardUsageForRequest(
        {
          "node-a": makeNodeResources({
            devices: [
              makeGpuDevice("GPU-fit", { memory_mib: 0, core_units: 50 }),
              makeGpuDevice("GPU-too-small", {
                memory_mib: 15360,
                core_units: 49,
              }),
            ],
          }),
        },
        {
          allocationMode: "fractional",
          selectedAccelerator: { type: "nvidia_gpu", product: "Tesla-T4" },
          requestedPerReplica: 0.5,
          replicaCount: 2,
        },
      ),
    ).toEqual({
      available: 1,
      placementCapacity: 1,
      requested: 1,
      total: 1,
      used: 1,
    });
  });

  it("calculates fractional GPU placement slots per physical card", () => {
    expect(
      calculatePhysicalCardUsageForRequest(
        {
          "node-a": makeNodeResources({
            devices: [
              makeGpuDevice("GPU-a", { memory_mib: 9216, core_units: 60 }),
              makeGpuDevice("GPU-b", { memory_mib: 9216, core_units: 60 }),
            ],
          }),
        },
        {
          allocationMode: "fractional",
          selectedAccelerator: { type: "nvidia_gpu", product: "Tesla-T4" },
          requestedPerReplica: 0.5,
          replicaCount: 3,
        },
      ),
    ).toEqual({
      available: 2,
      placementCapacity: 2,
      requested: 1.5,
      total: 2,
      used: 1.5,
    });
  });

  it("allows multiple fractional GPU replicas on one card when capacity fits", () => {
    expect(
      calculatePhysicalCardUsageForRequest(
        {
          "node-a": makeNodeResources({ devices: [makeGpuDevice("GPU-a")] }),
        },
        {
          allocationMode: "fractional",
          selectedAccelerator: { type: "nvidia_gpu", product: "Tesla-T4" },
          requestedPerReplica: 0.5,
          replicaCount: 2,
        },
      ),
    ).toEqual({
      available: 1,
      placementCapacity: 2,
      requested: 1,
      total: 1,
      used: 1,
    });
  });

  it("calculates vGPU card count by spread-style physical-card count", () => {
    expect(
      calculatePhysicalCardUsageForRequest(
        {
          "node-a": makeNodeResources({
            devices: [
              makeGpuDevice("GPU-a", { memory_mib: 8192, core_units: 100 }),
              makeGpuDevice("GPU-b", { memory_mib: 4096, core_units: 50 }),
            ],
          }),
        },
        {
          allocationMode: "vgpu",
          selectedAccelerator: { type: "nvidia_gpu", product: "Tesla-T4" },
          requestedPerReplica: 3,
          replicaCount: 1,
          memoryMiBPerCard: 4096,
          coreUnitsPerCard: 50,
        },
      ),
    ).toEqual({
      available: 2,
      placementCapacity: 2,
      requested: 3,
      total: 2,
      used: 2,
    });
  });

  it("packs vGPU replicas onto the minimum physical-card set", () => {
    const physicalCardResources = {
      "node-a": {
        allocatable: makeResourceInfo(16, 64),
        available: makeResourceInfo(16, 64),
        devices: [
          makeGpuDevice(
            "GPU-a",
            { memory_mib: 49152, core_units: 100 },
            { allocatable: { memory_mib: 49152, core_units: 100 } },
          ),
          makeGpuDevice(
            "GPU-b",
            { memory_mib: 49152, core_units: 100 },
            { allocatable: { memory_mib: 49152, core_units: 100 } },
          ),
        ],
      },
    } satisfies Record<string, NodeResourceStatus>;

    expect(
      calculateVgpuPhysicalCardUsage(physicalCardResources, {
        allocationMode: "vgpu",
        gpuPerReplica: 1,
        replicaCount: 2,
        memoryMiBPerCard: 24576,
        coreUnitsPerCard: 0,
        selectedAccelerator: { type: "nvidia_gpu", product: "Tesla-T4" },
      }),
    ).toBe(1);

    expect(
      calculateVgpuPhysicalCardUsage(physicalCardResources, {
        allocationMode: "vgpu",
        gpuPerReplica: 2,
        replicaCount: 1,
        memoryMiBPerCard: 24576,
        coreUnitsPerCard: 0,
        selectedAccelerator: { type: "nvidia_gpu", product: "Tesla-T4" },
      }),
    ).toBe(2);
  });

  it("sums matching device resources after endpoint allocation reuse", () => {
    const reusable = addBackEndpointDeviceAllocationsToNodeResources(
      {
        "node-a": makeNodeResources({
          devices: [
            makeGpuDevice("GPU-current", { memory_mib: 7680, core_units: 50 }),
          ],
        }),
      },
      {
        replicas: [
          {
            instance_id: "endpoint-a",
            node_id: "node-a",
            devices: [
              {
                uuid: "GPU-current",
                product: "Tesla-T4",
                memory_mib: 4096,
                core_units: 25,
                node_id: "node-a",
              },
            ],
          },
        ],
      },
      { type: "nvidia_gpu", product: "Tesla-T4" },
    );

    expect(
      sumMatchingDeviceAvailableResources(reusable, {
        type: "nvidia_gpu",
        product: "Tesla-T4",
      }),
    ).toEqual({
      coreUnits: 75,
      memoryMiB: 11776,
    });
  });

  it("builds card-level GPU resource rows from cluster resources", () => {
    expect(
      buildGpuCardResourceRows(
        {
          accelerator_metadata: {
            nvidia_gpu: {
              products: {
                "Tesla-T4": { memory_total_mib: 15360 },
              },
            },
          },
          allocatable: makeResourceInfo(32, 128, {
            "Tesla-T4": vgpuProduct(2, 30720, 200),
          }),
          available: makeResourceInfo(24, 96, {
            "Tesla-T4": vgpuProduct(1, 15360, 150),
          }),
          node_resources: nodeResources,
        },
        {
          type: "nvidia_gpu",
          product: "Tesla-T4",
        },
      ),
    ).toEqual([
      {
        acceleratorType: "nvidia_gpu",
        product: "Tesla-T4",
        matchesSelectedAccelerator: true,
        memoryTotalMiB: 15360,
        quantity: {
          available: 1,
          total: 2,
          used: 1,
          percent: 50,
        },
        memory: {
          available: 15360,
          total: 30720,
          used: 15360,
          percent: 50,
        },
        core: {
          available: 150,
          total: 200,
          used: 50,
          percent: 25,
        },
      },
    ]);
  });

  it("falls back to product groups when card-level products is empty", () => {
    expect(
      buildGpuCardResourceRows({
        accelerator_metadata: {
          nvidia_gpu: {
            products: {
              "Tesla-T4": { memory_total_mib: 15360 },
            },
          },
        },
        allocatable: {
          cpu: 32,
          memory: 128,
          accelerator_groups: {
            nvidia_gpu: {
              quantity: 2,
              product_groups: { "Tesla-T4": 2 },
              products: {},
            },
          },
        },
        available: {
          cpu: 24,
          memory: 96,
          accelerator_groups: {
            nvidia_gpu: {
              quantity: 1,
              product_groups: { "Tesla-T4": 1 },
              products: {},
            },
          },
        },
        node_resources: {
          "node-a": makeNodeResources({ devices: [makeGpuDevice("GPU-free")] }),
        },
      }),
    ).toEqual([
      {
        acceleratorType: "nvidia_gpu",
        product: "Tesla-T4",
        matchesSelectedAccelerator: true,
        memoryTotalMiB: 15360,
        quantity: {
          available: 1,
          total: 2,
          used: 1,
          percent: 50,
        },
        memory: {
          available: 15360,
          total: 15360,
          used: 0,
          percent: 0,
        },
        core: {
          available: 100,
          total: 100,
          used: 0,
          percent: 0,
        },
      },
    ]);
  });

  it("uses group availability for a single product when its breakdown is missing", () => {
    expect(
      buildGpuCardResourceRows({
        allocatable: makeResourceInfo(32, 128, { "Tesla-T4": { quantity: 2 } }),
        available: {
          cpu: 24,
          memory: 96,
          accelerator_groups: {
            nvidia_gpu: {
              quantity: 1.5,
              product_groups: null,
              products: null,
            },
          },
        },
        node_resources: null,
      })[0].quantity,
    ).toEqual({
      available: 1.5,
      total: 2,
      used: 0.5,
      percent: 25,
    });
  });

  it("builds a generic card row when product breakdown is missing", () => {
    expect(
      buildGpuCardResourceRows({
        allocatable: {
          cpu: 32,
          memory: 128,
          accelerator_groups: {
            nvidia_gpu: {
              quantity: 2,
              product_groups: null,
              products: null,
            },
          },
        },
        available: {
          cpu: 24,
          memory: 96,
          accelerator_groups: {
            nvidia_gpu: {
              quantity: 1,
              product_groups: null,
              products: null,
            },
          },
        },
        node_resources: null,
      }),
    ).toEqual([
      {
        acceleratorType: "nvidia_gpu",
        product: "",
        matchesSelectedAccelerator: true,
        memoryTotalMiB: undefined,
        quantity: {
          available: 1,
          total: 2,
          used: 1,
          percent: 50,
        },
        memory: {
          available: null,
          total: null,
          used: null,
          percent: 0,
        },
        core: {
          available: null,
          total: null,
          used: null,
          percent: 0,
        },
      },
    ]);
  });

  it("uses aggregate available quantity for summary rows when cards are partially allocated", () => {
    expect(
      buildGpuCardResourceRows({
        allocatable: makeResourceInfo(32, 128, {
          "Tesla-T4": vgpuProduct(2, 30720, 200),
        }),
        available: makeResourceInfo(24, 96, {
          "Tesla-T4": vgpuProduct(1.5, 23040, 150),
        }),
        node_resources: {
          "node-a": {
            allocatable: makeResourceInfo(16, 64),
            available: makeResourceInfo(12, 48),
            devices: [
              makeGpuDevice("GPU-full"),
              makeGpuDevice("GPU-vgpu-used", {
                memory_mib: 7680,
                core_units: 50,
              }),
            ],
          },
        },
      })[0].quantity,
    ).toEqual({
      available: 1.5,
      total: 2,
      used: 0.5,
      percent: 25,
    });
  });

  it("falls back to aggregate availability when device details are incomplete", () => {
    expect(
      buildGpuCardResourceRows({
        allocatable: makeResourceInfo(32, 128, { "Tesla-T4": { quantity: 1 } }),
        available: makeResourceInfo(24, 96, { "Tesla-T4": { quantity: 1 } }),
        node_resources: {
          "node-a": makeNodeResources({
            devices: [makeGpuDevice("GPU-missing-available", null)],
          }),
        },
      })[0].quantity,
    ).toEqual({
      available: 1,
      total: 1,
      used: 0,
      percent: 0,
    });
  });

  it("does not treat unknown available device resources as fully used", () => {
    const row = buildGpuDeviceResourceRows({
      "node-a": makeNodeResources({
        devices: [makeGpuDevice("GPU-unknown", null)],
      }),
    })[0];

    expect(row.memory).toEqual({
      available: null,
      total: 15360,
      used: null,
      percent: 0,
    });
    expect(row.core).toEqual({
      available: null,
      total: 100,
      used: null,
      percent: 0,
    });
  });

  it("excludes unhealthy devices from device-level accelerator pools", () => {
    const rows = buildGpuCardResourceRows({
      allocatable: makeResourceInfo(32, 128, { "Tesla-T4": 2 }),
      available: makeResourceInfo(24, 96, { "Tesla-T4": 2 }),
      node_resources: {
        "node-a": makeNodeResources({
          devices: [
            makeGpuDevice("GPU-healthy", { memory_mib: 4096, core_units: 10 }),
            makeGpuDevice("GPU-unhealthy", FULL_T4, { health: false }),
          ],
        }),
      },
    });

    expect(rows[0].memory).toEqual({
      available: 4096,
      total: 15360,
      used: 11264,
      percent: 73,
    });
    expect(rows[0].core).toEqual({
      available: 10,
      total: 100,
      used: 90,
      percent: 90,
    });
  });

  it("builds used-over-total GPU device rows from node resources", () => {
    expect(
      buildGpuDeviceResourceRows(nodeResources, {
        type: "nvidia_gpu",
        product: "Tesla-T4",
      }),
    ).toEqual([
      {
        acceleratorType: "nvidia_gpu",
        nodeName: "node-a",
        uuid: "GPU-11111111-2222-3333-4444-555555555555",
        shortUuid: "GPU-1111...555555",
        gpuNumber: 1,
        product: "Tesla-T4",
        healthy: true,
        fullFree: false,
        matchesSelectedAccelerator: true,
        memory: {
          available: 7680,
          total: 15360,
          used: 7680,
          percent: 50,
        },
        core: {
          available: 50,
          total: 100,
          used: 50,
          percent: 50,
        },
      },
      {
        acceleratorType: "nvidia_gpu",
        nodeName: "node-b",
        uuid: "GPU-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
        shortUuid: "GPU-aaaa...eeeeee",
        gpuNumber: 1,
        product: "Tesla-A10",
        healthy: false,
        fullFree: false,
        matchesSelectedAccelerator: false,
        memory: {
          available: 12288,
          total: 24576,
          used: 12288,
          percent: 50,
        },
        core: {
          available: 75,
          total: 100,
          used: 25,
          percent: 25,
        },
      },
    ]);
  });

  it("treats GPU devices as matching when no accelerator is selected", () => {
    const rows = buildGpuDeviceResourceRows(nodeResources);

    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.matchesSelectedAccelerator)).toBe(true);
  });

  it("matches bare recipe-style product names against vendor-prefixed cluster products", () => {
    // A recipe/catalog preset uses bare model names ("T4") while the cluster
    // reports decorated products ("Tesla-T4") — the two schemes must line up
    // instead of filtering every row out.
    const rows = buildGpuDeviceResourceRows(nodeResources, {
      type: "nvidia_gpu",
      product: "T4",
    });

    expect(
      rows.map((row) => [row.product, row.matchesSelectedAccelerator]),
    ).toEqual([
      ["Tesla-T4", true],
      ["Tesla-A10", false],
    ]);
  });

  it("builds node physical GPU rows without device-level details", () => {
    expect(
      buildNodePhysicalGpuResourceRows(
        {
          "node-b": {
            allocatable: makeResourceInfo(16, 64, {
              "Tesla-T4": 1,
              "Tesla-A10": 1,
            }),
            available: makeResourceInfo(10, 48, {
              "Tesla-T4": 0,
              "Tesla-A10": 1,
            }),
          },
          "node-a": {
            allocatable: makeResourceInfo(8, 32, {
              "Tesla-T4": { quantity: 2 },
            }),
            available: makeResourceInfo(6, 24, { "Tesla-T4": { quantity: 1 } }),
          },
        },
        {
          type: "nvidia_gpu",
          product: "Tesla-T4",
        },
      ),
    ).toEqual([
      {
        cpu: {
          available: 6,
          percent: 25,
          total: 8,
          used: 2,
        },
        memory: {
          available: 24,
          percent: 25,
          total: 32,
          used: 8,
        },
        nodeName: "node-a",
        quantity: {
          available: 1,
          percent: 50,
          total: 2,
          used: 1,
        },
      },
      {
        cpu: {
          available: 10,
          percent: 38,
          total: 16,
          used: 6,
        },
        memory: {
          available: 48,
          percent: 25,
          total: 64,
          used: 16,
        },
        nodeName: "node-b",
        quantity: {
          available: 0,
          percent: 100,
          total: 1,
          used: 1,
        },
      },
    ]);
  });

  it("orders GPU devices by physical order within each node", () => {
    const rows = buildGpuDeviceResourceRows({
      "node-a": makeNodeResources({
        devices: [
          makeGpuDevice("GPU-node-a-bbbbbbbb", FULL_T4, { order: 1 }),
          makeGpuDevice("GPU-node-a-aaaaaaaa", FULL_T4, { order: 0 }),
        ],
      }),
      "node-b": makeNodeResources({
        devices: [makeGpuDevice("GPU-node-b-cccccccc", FULL_T4, { order: 0 })],
      }),
    });

    expect(
      rows.map((row) => ({
        gpuNumber: row.gpuNumber,
        nodeName: row.nodeName,
        uuid: row.uuid,
      })),
    ).toEqual([
      {
        gpuNumber: 0,
        nodeName: "node-a",
        uuid: "GPU-node-a-aaaaaaaa",
      },
      {
        gpuNumber: 1,
        nodeName: "node-a",
        uuid: "GPU-node-a-bbbbbbbb",
      },
      {
        gpuNumber: 0,
        nodeName: "node-b",
        uuid: "GPU-node-b-cccccccc",
      },
    ]);
  });

  it("falls back to UUID order when GPU device order is missing", () => {
    const rows = buildGpuDeviceResourceRows({
      "node-a": makeNodeResources({
        devices: [
          makeGpuDevice("GPU-node-a-bbbbbbbb"),
          makeGpuDevice("GPU-node-a-aaaaaaaa"),
        ],
      }),
    });

    expect(
      rows.map((row) => ({
        gpuNumber: row.gpuNumber,
        nodeName: row.nodeName,
        uuid: row.uuid,
      })),
    ).toEqual([
      {
        gpuNumber: 1,
        nodeName: "node-a",
        uuid: "GPU-node-a-aaaaaaaa",
      },
      {
        gpuNumber: 2,
        nodeName: "node-a",
        uuid: "GPU-node-a-bbbbbbbb",
      },
    ]);
  });

  it("filters GPU device rows by node, product, and search text", () => {
    const rows = buildGpuDeviceResourceRows(nodeResources);

    expect(
      filterGpuDeviceResourceRows(rows, {
        nodeName: "node-a",
        product: "Tesla-T4",
        search: "5555",
      }).map((row) => row.uuid),
    ).toEqual(["GPU-11111111-2222-3333-4444-555555555555"]);
  });

  it("does not expose vGPU slot fields in the device view model", () => {
    const row = buildGpuDeviceResourceRows(nodeResources)[0];

    expect(
      Object.keys(row).some((key) => key.toLowerCase().includes("slot")),
    ).toBe(false);
  });

  it("clamps out-of-range device resource pools and treats non-finite values as unknown", () => {
    const rows = buildGpuDeviceResourceRows({
      "node-a": makeNodeResources({
        devices: [
          makeGpuDevice("GPU-over-available", {
            memory_mib: 20000,
            core_units: -10,
          }),
          makeGpuDevice(
            "GPU-non-finite",
            { memory_mib: 1000, core_units: Number.POSITIVE_INFINITY },
            { allocatable: { memory_mib: Number.NaN, core_units: 100 } },
          ),
        ],
      }),
    });

    const overAvailableRow = rows.find(
      (row) => row.uuid === "GPU-over-available",
    );
    const nonFiniteRow = rows.find((row) => row.uuid === "GPU-non-finite");

    expect(overAvailableRow?.memory).toEqual({
      available: 15360,
      total: 15360,
      used: 0,
      percent: 0,
    });
    expect(overAvailableRow?.core).toEqual({
      available: 0,
      total: 100,
      used: 100,
      percent: 100,
    });
    expect(nonFiniteRow?.memory).toEqual({
      available: 1000,
      total: null,
      used: null,
      percent: 0,
    });
    expect(nonFiniteRow?.core).toEqual({
      available: null,
      total: 100,
      used: null,
      percent: 0,
    });
  });

  it("calculates virtual card capacity from device-level available pools", () => {
    expect(
      calculateVgpuCardCapacity(nodeResources, {
        selectedAccelerator: {
          type: "nvidia_gpu",
          product: "Tesla-T4",
        },
        memoryMiBPerCard: 4096,
        coreUnitsPerCard: 50,
      }),
    ).toEqual({
      matchingDeviceCount: 1,
      totalCards: 1,
    });
  });

  it("caps vGPU capacity at usable physical card count", () => {
    expect(
      calculateVgpuCardCapacity(
        {
          "node-a": makeNodeResources({ devices: [makeGpuDevice("GPU-free")] }),
        },
        {
          selectedAccelerator: {
            type: "nvidia_gpu",
            product: "Tesla-T4",
          },
          memoryMiBPerCard: 4096,
          coreUnitsPerCard: 10,
        },
      ),
    ).toEqual({
      matchingDeviceCount: 1,
      totalCards: 1,
    });
  });

  it("excludes cards whose memory or core pool is fully allocated from vGPU capacity", () => {
    expect(
      calculateVgpuCardCapacity(
        {
          "node-a": makeNodeResources({
            devices: [
              makeGpuDevice("GPU-usable", { memory_mib: 4096, core_units: 10 }),
              makeGpuDevice("GPU-memory-full", {
                memory_mib: 0,
                core_units: 100,
              }),
              makeGpuDevice("GPU-core-full", {
                memory_mib: 15360,
                core_units: 0,
              }),
            ],
          }),
        },
        {
          selectedAccelerator: {
            type: "nvidia_gpu",
            product: "Tesla-T4",
          },
          memoryMiBPerCard: 4096,
          coreUnitsPerCard: 10,
        },
      ),
    ).toEqual({
      matchingDeviceCount: 3,
      totalCards: 1,
    });
  });

  it("excludes unhealthy cards from vGPU capacity", () => {
    expect(
      calculateVgpuCardCapacity(
        {
          "node-a": makeNodeResources({
            devices: [
              makeGpuDevice("GPU-healthy", {
                memory_mib: 4096,
                core_units: 10,
              }),
              makeGpuDevice("GPU-unhealthy", FULL_T4, { health: false }),
            ],
          }),
        },
        {
          selectedAccelerator: {
            type: "nvidia_gpu",
            product: "Tesla-T4",
          },
          memoryMiBPerCard: 4096,
          coreUnitsPerCard: 10,
        },
      ),
    ).toEqual({
      matchingDeviceCount: 1,
      totalCards: 1,
    });
  });

  it("treats zero vGPU core percent as unconfigured while still requiring remaining core on the card", () => {
    expect(
      calculateVgpuCardCapacity(
        {
          "node-a": makeNodeResources({
            devices: [
              makeGpuDevice("GPU-shared-core", {
                memory_mib: 8192,
                core_units: 10,
              }),
              makeGpuDevice("GPU-core-full", {
                memory_mib: 8192,
                core_units: 0,
              }),
            ],
          }),
        },
        {
          selectedAccelerator: {
            type: "nvidia_gpu",
            product: "Tesla-T4",
          },
          memoryMiBPerCard: 4096,
          coreUnitsPerCard: 0,
        },
      ),
    ).toEqual({
      matchingDeviceCount: 2,
      totalCards: 1,
    });
  });

  it("calculates the largest per-card vGPU memory boundary from usable devices", () => {
    const fragmentedL20Resources = {
      "node-l20": makeNodeResources({
        devices: [
          makeGpuDevice(
            "GPU-l20-low-memory",
            { memory_mib: 1012, core_units: 30 },
            {
              product: "NVIDIA-L20",
              allocatable: { memory_mib: 46068, core_units: 100 },
            },
          ),
          makeGpuDevice(
            "GPU-l20-rounded-seven-gib",
            { memory_mib: 7156, core_units: 15 },
            {
              product: "NVIDIA-L20",
              allocatable: { memory_mib: 46068, core_units: 100 },
            },
          ),
        ],
      }),
    } satisfies Record<string, NodeResourceStatus>;

    expect(
      calculateVgpuMemoryBoundaryMiB(fragmentedL20Resources, {
        selectedAccelerator: {
          type: "nvidia_gpu",
          product: "NVIDIA-L20",
        },
        requestedCardCount: 1,
        coreUnitsPerCard: 0,
      }),
    ).toBe(7156);
    expect(
      calculateVgpuMemoryBoundaryMiB(fragmentedL20Resources, {
        selectedAccelerator: {
          type: "nvidia_gpu",
          product: "NVIDIA-L20",
        },
        requestedCardCount: 2,
        coreUnitsPerCard: 0,
      }),
    ).toBe(1012);
  });

  it.each([
    { available: 16333, cards: 1 },
    { available: 16332, cards: 0 },
  ])(
    "keeps the existing 0.05 GiB display tolerance at $available MiB",
    ({ available, cards }) => {
      const result = calculateVgpuCardCapacity(
        {
          "node-a": placementNodeWithDevices([
            placementDevice("GPU-a", available, 100, 16384),
          ]),
        },
        {
          selectedAccelerator: placementAccelerator,
          memoryMiBPerCard: 16384,
          coreUnitsPerCard: 0,
        },
      );
      expect(result.totalCards).toBe(cards);
    },
  );

  it("counts vGPU card capacity with displayed GiB memory alignment", () => {
    const fragmentedL20Resources = {
      "node-l20": makeNodeResources({
        devices: [
          makeGpuDevice(
            "GPU-l20-low-memory",
            { memory_mib: 1012, core_units: 40 },
            {
              product: "NVIDIA-L20",
              allocatable: { memory_mib: 46068, core_units: 100 },
            },
          ),
          makeGpuDevice(
            "GPU-l20-rounded-seven-gib",
            { memory_mib: 7156, core_units: 50 },
            {
              product: "NVIDIA-L20",
              allocatable: { memory_mib: 46068, core_units: 100 },
            },
          ),
        ],
      }),
    } satisfies Record<string, NodeResourceStatus>;

    expect(
      calculateVgpuCardCapacity(fragmentedL20Resources, {
        selectedAccelerator: {
          type: "nvidia_gpu",
          product: "NVIDIA-L20",
        },
        memoryMiBPerCard: 1024,
        coreUnitsPerCard: 0,
      }),
    ).toEqual({
      matchingDeviceCount: 2,
      totalCards: 2,
    });

    expect(
      calculateVgpuCardCapacity(fragmentedL20Resources, {
        selectedAccelerator: {
          type: "nvidia_gpu",
          product: "NVIDIA-L20",
        },
        memoryMiBPerCard: 1024,
        coreUnitsPerCard: 45,
      }),
    ).toEqual({
      matchingDeviceCount: 2,
      totalCards: 1,
    });
  });
});

describe("countPhysicalDevicesByProduct", () => {
  it("counts every device per product across nodes, healthy or not", () => {
    const counts = countPhysicalDevicesByProduct({
      "node-a": makeNodeResources({
        devices: [
          makeGpuDevice("free"),
          makeGpuDevice("partial", { memory_mib: 1, core_units: 1 }),
          makeGpuDevice("unhealthy", null, { health: false }),
        ],
      }),
      "node-b": makeNodeResources({
        devices: [makeGpuDevice("l40s", FULL_T4, { product: "L40S" })],
      }),
      "node-c": makeNodeResources(),
    });

    expect(Object.fromEntries(counts)).toEqual({ "Tesla-T4": 3, L40S: 1 });
  });
});

describe("nodes without GPU details", () => {
  const cpuOnlyNode: NodeResourceStatus = {
    allocatable: makeResourceInfo(8, 32),
    available: makeResourceInfo(6, 24),
  };

  it("counts no GPU capacity on a node that lists no devices", () => {
    const t4 = { type: "nvidia_gpu", product: "Tesla-T4" };

    expect(
      sumMatchingDeviceAvailableResources({ "node-c": cpuOnlyNode }, t4),
    ).toEqual({ coreUnits: 0, memoryMiB: 0 });
    expect(
      calculatePhysicalCardUsageForRequest(
        { "node-c": cpuOnlyNode },
        {
          allocationMode: "full",
          selectedAccelerator: t4,
          requestedPerReplica: 1,
          replicaCount: 1,
        },
      ),
    ).toMatchObject({ available: 0, placementCapacity: 0, total: 0 });
  });

  it("builds a zero-GPU row for a CPU-only node", () => {
    expect(
      buildNodePhysicalGpuResourceRows({
        "node-c": cpuOnlyNode,
        "node-d": makeNodeResources(),
      }),
    ).toMatchObject([
      {
        nodeName: "node-c",
        cpu: { available: 6, total: 8, used: 2 },
        memory: { available: 24, total: 32, used: 8 },
        quantity: { available: 0, total: 0, used: 0 },
      },
      { nodeName: "node-d", quantity: { available: 0, total: 0, used: 0 } },
    ]);
  });
});
