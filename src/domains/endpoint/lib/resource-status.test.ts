import { describe, expect, it } from "vitest";
import type {
  ClusterResourceInfo,
  EndpointResourceStatus,
} from "@/foundation/types/resource-types";
import {
  getEndpointGpuResourceGroups,
  getEndpointReplicaResourceGroups,
  getEndpointReplicaResourceRows,
  getEndpointResourceSummaryRows,
  getEndpointRuntimeNodeGroups,
  getEndpointRuntimeResourceRows,
  resolveReplicaSelection,
} from "./resource-status";

const hostRow = (
  nodeId: string,
  cpu: [number | null, number | null],
  memory: [number | null, number | null],
) => ({
  nodeId,
  cpu: { used: cpu[0], allocated: cpu[1] },
  memory: { used: memory[0], allocated: memory[1] },
});

describe("endpoint resource status helpers", () => {
  it("sums host resources on their node without repeating them for multiple GPUs", () => {
    const devices = getEndpointGpuResourceGroups({
      replicas: [
        {
          instance_id: "replica-a",
          node_id: "node-a",
          devices: ["GPU-1", "GPU-2"].map((uuid) => ({
            uuid,
            node_id: "node-a",
            product: "Tesla-T4",
            memory_mib: 8192,
            core_units: 100,
          })),
        },
      ],
    });
    const groups = getEndpointRuntimeNodeGroups(
      [
        hostRow("node-a", [0.125, 1.5], [0.5, 2]),
        hostRow("node-a", [0.25, 2], [1.25, 4]),
        hostRow("node-b", [0.5, 1], [1, 2]),
      ],
      devices,
    );
    expect(groups).toHaveLength(2);
    const a = groups.find((group) => group.nodeId === "node-a");
    expect(a?.devices).toHaveLength(2);
    expect(a).toMatchObject({
      cpu: { used: 0.375, allocated: 3.5 },
      memory: { used: 1.75, allocated: 6 },
    });
    expect(groups.find((group) => group.nodeId === "node-b")).toMatchObject({
      devices: [],
      cpu: { used: 0.5, allocated: 1 },
      memory: { used: 1, allocated: 2 },
    });
  });

  it.each([
    ["a hover over the selection", "a", "b", "b", "a"],
    ["an absent selection", "removed", null, null, null],
    ["an absent hover", "a", "removed", "a", "a"],
  ] as const)(
    "resolves the highlighted replica for %s",
    (_case, selectedKey, hoveredKey, activeKey, expectedSelectedKey) => {
      expect(
        resolveReplicaSelection({
          currentKeys: new Set(["a", "b"]),
          selectedKey,
          hoveredKey,
        }),
      ).toEqual({ activeKey, selectedKey: expectedSelectedKey });
    },
  );

  it.each([
    {
      name: "explicit zero",
      rows: [hostRow("cpu-node", [0, 0], [0, 0])],
      expected: {
        cpu: { used: 0, allocated: 0 },
        memory: { used: 0, allocated: 0 },
      },
    },
    {
      name: "independently missing values",
      rows: [
        hostRow("cpu-node", [0.2, 1], [0.5, 2]),
        hostRow("cpu-node", [null, 2], [1, null]),
      ],
      expected: {
        cpu: { used: null, allocated: 3 },
        memory: { used: 1.5, allocated: null },
      },
    },
  ])("keeps $name on CPU-only nodes", ({ rows, expected }) => {
    const groups = getEndpointRuntimeNodeGroups(rows, []);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      nodeId: "cpu-node",
      devices: [],
      ...expected,
    });
  });

  it.each([
    { allocated: 2.528, used: 1.264, percent: 50, shown: "1.26 / 2.53" },
    { allocated: 2, used: 0, percent: 0, shown: "0.00 / 2.00" },
    { allocated: 0, used: 0.5, percent: null, shown: "0.50 / 0.00" },
    { allocated: undefined, used: 1, percent: null, shown: "1.00 / -" },
    { allocated: 2, used: undefined, percent: null, shown: "- / 2.00" },
    {
      allocated: 2,
      used: 3.166,
      percent: 100,
      shown: "3.17 / 2.00",
      excessLabel: "1.17",
    },
  ])(
    "compares actual usage $used with reservation $allocated",
    ({ allocated, used, percent, shown, excessLabel }) => {
      const samples =
        used === undefined
          ? []
          : [
              {
                metric: "neutree_endpoint_replica_cpu_usage_cores",
                labels: {
                  node: "node-a",
                  replica: "replica-a",
                  instance_id: "actor-a",
                  container: "Backend",
                  container_id: "container-a",
                  workload_role: "backend",
                },
                value: used,
                observed_at: 990,
              },
              {
                metric: "neutree_endpoint_replica_memory_working_set_bytes",
                labels: {
                  node: "node-a",
                  replica: "replica-a",
                  instance_id: "actor-a",
                  container: "Backend",
                  container_id: "container-a",
                  workload_role: "backend",
                },
                value: 1024 ** 3,
                observed_at: 990,
              },
            ];
      const row = getEndpointRuntimeResourceRows(
        {
          replicas: [
            {
              instance_id: "replica-a",
              replica_id: "replica-a",
              node_id: "node-a",
              cpu_cores: allocated,
              memory_gib: 4,
            },
          ],
        },
        samples,
        1000,
      )[0];
      expect(row.cpu).toMatchObject({
        allocated: allocated ?? null,
        used: used ?? null,
        percent,
        excessLabel: excessLabel ?? null,
      });
      expect(`${row.cpu.usedLabel} / ${row.cpu.allocatedLabel}`).toBe(shown);
      if (used !== undefined)
        expect(row.memory).toMatchObject({
          used: 1,
          allocated: 4,
          percent: 25,
          usedLabel: "1.0",
          allocatedLabel: "4.0",
        });
    },
  );

  it("builds product summary rows from endpoint resource status", () => {
    const resourceStatus: EndpointResourceStatus = {
      summary: {
        products: {
          "Tesla-T4": {
            memory_mib: 23040,
            core_units: 150,
          },
          "Tesla-A10": {
            memory_mib: 15360,
            core_units: 100,
          },
        },
      },
      replicas: [],
    };

    expect(getEndpointResourceSummaryRows(resourceStatus)).toEqual([
      {
        product: "Tesla-A10",
        memoryMiB: 15360,
        coreUnits: 100,
      },
      {
        product: "Tesla-T4",
        memoryMiB: 23040,
        coreUnits: 150,
      },
    ]);
  });

  it("builds replica device rows with actual/physical usage when pools exist", () => {
    const resourceStatus: EndpointResourceStatus = {
      summary: null,
      replicas: [
        {
          instance_id: "endpoint-abc",
          replica_id: "uid-1",
          node_id: "node-1",
          devices: [
            {
              uuid: "GPU-1",
              vdevice_index: "1",
              product: "Tesla-T4",
              memory_mib: 15360,
              core_units: 100,
              node_id: "node-1",
              allocatable: { memory_mib: 16384, core_units: 100 },
              available: { memory_mib: 4096, core_units: 80 },
            },
          ],
        },
        {
          instance_id: "endpoint-def",
          node_id: "node-2",
          devices: [
            {
              uuid: "GPU-2",
              product: "Tesla-T4",
              memory_mib: 7680,
              core_units: 50,
              node_id: "node-2",
            },
          ],
        },
      ],
    };

    expect(getEndpointReplicaResourceRows(resourceStatus)).toEqual([
      {
        instanceId: "endpoint-abc",
        replicaId: "uid-1",
        nodeId: "node-1",
        uuid: "GPU-1",
        order: null,
        product: "Tesla-T4",
        memoryMiB: 15360,
        coreUnits: 100,
        physicalMemoryMiB: 16384,
        actualMemoryMiB: 12288,
        modelWeightsMiB: null,
        kvCacheCapacityMiB: null,
        vdeviceIndex: "1",
      },
      {
        instanceId: "endpoint-def",
        replicaId: "",
        nodeId: "node-2",
        uuid: "GPU-2",
        order: null,
        product: "Tesla-T4",
        memoryMiB: 7680,
        coreUnits: 50,
        physicalMemoryMiB: null,
        actualMemoryMiB: null,
        modelWeightsMiB: null,
        kvCacheCapacityMiB: null,
      },
    ]);
  });

  it("uses matching cluster metadata when device physical VRAM is unavailable", () => {
    const resourceStatus: EndpointResourceStatus = {
      summary: null,
      replicas: [
        {
          instance_id: "endpoint-abc",
          node_id: "node-1",
          devices: [
            {
              uuid: "GPU-1",
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 50,
              node_id: "node-1",
            },
          ],
        },
      ],
    };
    const clusterResourceInfo: ClusterResourceInfo = {
      allocatable: null,
      available: null,
      node_resources: null,
      accelerator_metadata: {
        nvidia_gpu: {
          products: {
            "Tesla-T4": { memory_total_mib: 15 * 1024 },
          },
        },
      },
    };

    expect(
      getEndpointReplicaResourceRows(resourceStatus, {
        clusterResourceInfo,
        acceleratorType: "nvidia_gpu",
      })[0].physicalMemoryMiB,
    ).toBe(15 * 1024);
  });

  it("keeps physical VRAM unknown when cluster metadata does not match the device", () => {
    const resourceStatus: EndpointResourceStatus = {
      summary: null,
      replicas: [
        {
          instance_id: "endpoint-abc",
          node_id: "node-1",
          devices: [
            {
              uuid: "GPU-1",
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 50,
              node_id: "node-1",
            },
          ],
        },
      ],
    };
    const clusterResourceInfo: ClusterResourceInfo = {
      allocatable: null,
      available: null,
      node_resources: null,
      accelerator_metadata: {
        nvidia_gpu: {
          products: {
            "NVIDIA-L40S": { memory_total_mib: 48 * 1024 },
          },
        },
      },
    };

    expect(
      getEndpointReplicaResourceRows(resourceStatus, {
        clusterResourceInfo,
        acceleratorType: "nvidia_gpu",
      })[0].physicalMemoryMiB,
    ).toBeNull();
  });

  it("groups replica devices by node for multi-node replicas", () => {
    const resourceStatus: EndpointResourceStatus = {
      summary: null,
      replicas: [
        {
          instance_id: "endpoint-abc",
          replica_id: "endpoint-abc-multi",
          node_id: "node-1",
          devices: [
            {
              uuid: "GPU-1",
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 0,
              node_id: "node-1",
            },
            {
              uuid: "GPU-2",
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 0,
              node_id: "node-1",
            },
            {
              uuid: "GPU-3",
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 0,
              node_id: "node-2",
            },
          ],
        },
      ],
    };

    expect(getEndpointReplicaResourceGroups(resourceStatus)).toEqual([
      {
        instanceId: "endpoint-abc",
        replicaId: "endpoint-abc-multi",
        deviceCount: 3,
        memoryMiB: 24576,
        coreUnits: 0,
        modelWeightsMiB: null,
        kvCacheCapacityMiB: null,
        nodeCount: 2,
        maxNodeDeviceCount: 2,
        nodes: [
          {
            nodeId: "node-1",
            deviceCount: 2,
            memoryMiB: 16384,
            coreUnits: 0,
            devices: [
              {
                instanceId: "endpoint-abc",
                replicaId: "endpoint-abc-multi",
                nodeId: "node-1",
                uuid: "GPU-1",
                order: null,
                product: "Tesla-T4",
                memoryMiB: 8192,
                coreUnits: 0,
                physicalMemoryMiB: null,
                actualMemoryMiB: null,
                modelWeightsMiB: null,
                kvCacheCapacityMiB: null,
              },
              {
                instanceId: "endpoint-abc",
                replicaId: "endpoint-abc-multi",
                nodeId: "node-1",
                uuid: "GPU-2",
                order: null,
                product: "Tesla-T4",
                memoryMiB: 8192,
                coreUnits: 0,
                physicalMemoryMiB: null,
                actualMemoryMiB: null,
                modelWeightsMiB: null,
                kvCacheCapacityMiB: null,
              },
            ],
          },
          {
            nodeId: "node-2",
            deviceCount: 1,
            memoryMiB: 8192,
            coreUnits: 0,
            devices: [
              {
                instanceId: "endpoint-abc",
                replicaId: "endpoint-abc-multi",
                nodeId: "node-2",
                uuid: "GPU-3",
                order: null,
                product: "Tesla-T4",
                memoryMiB: 8192,
                coreUnits: 0,
                physicalMemoryMiB: null,
                actualMemoryMiB: null,
                modelWeightsMiB: null,
                kvCacheCapacityMiB: null,
              },
            ],
          },
        ],
      },
    ]);
  });

  it("orders replica devices by physical order with UUID fallback", () => {
    const resourceStatus: EndpointResourceStatus = {
      summary: null,
      replicas: [
        {
          instance_id: "endpoint-abc",
          replica_id: "endpoint-abc-xgpwv",
          node_id: "node-1",
          devices: [
            {
              uuid: "GPU-node-a-bbbbbbbb",
              order: 1,
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 0,
              node_id: "node-1",
            },
            {
              uuid: "GPU-node-a-aaaaaaaa",
              order: 0,
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 0,
              node_id: "node-1",
            },
            {
              uuid: "GPU-node-a-zzzzzzzz",
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 0,
              node_id: "node-1",
            },
          ],
        },
      ],
    };

    expect(
      getEndpointReplicaResourceGroups(resourceStatus)[0].nodes[0].devices.map(
        (device) => ({
          order: device.order,
          uuid: device.uuid,
        }),
      ),
    ).toEqual([
      { order: 0, uuid: "GPU-node-a-aaaaaaaa" },
      { order: 1, uuid: "GPU-node-a-bbbbbbbb" },
      { order: null, uuid: "GPU-node-a-zzzzzzzz" },
    ]);
  });

  it("merges a Replica split across backend rows by Replica identity", () => {
    const resourceStatus: EndpointResourceStatus = {
      summary: null,
      replicas: [
        {
          instance_id: "endpoint-abc",
          replica_id: "replica-0",
          node_id: "node-1",
          devices: [
            {
              uuid: "GPU-1",
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 50,
              node_id: "node-1",
            },
          ],
        },
        {
          instance_id: "endpoint-abc",
          replica_id: "replica-0",
          node_id: "node-2",
          devices: [
            {
              uuid: "GPU-2",
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 50,
              node_id: "node-2",
            },
          ],
        },
      ],
    };

    const groups = getEndpointReplicaResourceGroups(resourceStatus);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      replicaId: "replica-0",
      deviceCount: 2,
      nodeCount: 2,
    });
  });

  it("groups allocations by physical GPU for the capacity map", () => {
    const resourceStatus: EndpointResourceStatus = {
      summary: null,
      replicas: [
        {
          instance_id: "endpoint-abc",
          replica_id: "replica-0",
          devices: [
            {
              uuid: "GPU-1",
              order: 0,
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 50,
              node_id: "node-1",
            },
          ],
        },
        {
          instance_id: "endpoint-abc",
          replica_id: "replica-1",
          devices: [
            {
              uuid: "GPU-1",
              order: 0,
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 50,
              node_id: "node-1",
            },
            {
              uuid: "GPU-2",
              order: 1,
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 50,
              node_id: "node-1",
            },
          ],
        },
      ],
    };

    const groups = getEndpointGpuResourceGroups(resourceStatus);
    expect(groups.map((group) => group.uuid)).toEqual(["GPU-1", "GPU-2"]);
    expect(
      groups[0].allocations.map((allocation) => allocation.replicaIndex),
    ).toEqual([0, 1]);
  });

  it("uses the UUID as the final ordering key for identical device positions", () => {
    const resourceStatus: EndpointResourceStatus = {
      summary: null,
      replicas: [
        {
          instance_id: "endpoint-abc",
          replica_id: "replica-0",
          devices: [
            {
              uuid: "GPU-z",
              order: 0,
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 50,
              node_id: "node-1",
            },
            {
              uuid: "GPU-a",
              order: 0,
              product: "Tesla-T4",
              memory_mib: 8192,
              core_units: 50,
              node_id: "node-1",
            },
          ],
        },
      ],
    };

    expect(
      getEndpointGpuResourceGroups(resourceStatus).map((group) => group.uuid),
    ).toEqual(["GPU-a", "GPU-z"]);
  });

  it("returns empty rows when endpoint resources are missing", () => {
    expect(getEndpointResourceSummaryRows(null)).toEqual([]);
    expect(getEndpointReplicaResourceRows(undefined)).toEqual([]);
    expect(getEndpointReplicaResourceGroups(undefined)).toEqual([]);
  });
});
