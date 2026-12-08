import { describe, expect, it } from "vitest";
import type {
  ClusterResourceInfo,
  EndpointResourceStatus,
} from "@/foundation/types/resource-types";
import {
  getEndpointGpuResourceGroups,
  getEndpointHostResourceSummary,
  getEndpointReplicaResourceGroups,
  getEndpointReplicaResourceRows,
  getEndpointResourceSummaryRows,
  resolveReplicaSelection,
} from "./resource-status";

const hostReplica = (
  id: string,
  node: string,
  cpu: number | null | undefined,
  memory: number | null | undefined,
) => ({ instance_id: id, node_id: node, cpu_cores: cpu, memory_gib: memory });

const hostSamples = (
  replica: ReturnType<typeof hostReplica>,
  cpu: number | null | undefined,
  memory: number | null | undefined,
) => {
  const metrics: [string, number | null | undefined][] = [
    ["cpu_usage_cores", cpu],
    ["memory_working_set_bytes", memory == null ? memory : memory * 1024 ** 3],
  ];
  return metrics.flatMap(([metric, value]) =>
    value == null
      ? []
      : [
          {
            metric: `neutree_endpoint_replica_${metric}`,
            value,
            observed_at: 990,
            labels: {
              node: replica.node_id,
              replica: replica.instance_id,
              instance_id: `actor-${replica.instance_id}`,
              container: "Backend",
              container_id: `container-${replica.instance_id}`,
              workload_role: "backend",
            },
          },
        ],
  );
};

describe("endpoint resource status helpers", () => {
  it("sums Endpoint host resources across nodes once per replica regardless of GPU count", () => {
    const replicas = [
      {
        ...hostReplica("a", "node-a", 1.5, 2),
        devices: ["GPU-1", "GPU-2"].map((uuid) => ({
          uuid,
          node_id: "node-a",
          product: "Tesla-T4",
          memory_mib: 8192,
          core_units: 100,
        })),
      },
      hostReplica("b", "node-a", 2, 4),
      hostReplica("c", "node-b", 1, 2),
    ];
    const summary = getEndpointHostResourceSummary(
      { replicas },
      [
        ...hostSamples(replicas[0], 0.125, 0.5),
        ...hostSamples(replicas[1], 0.25, 1.25),
        ...hostSamples(replicas[2], 0.5, 1),
      ],
      1000,
    );
    expect(summary).toMatchObject({
      cpu: { used: 0.875, allocated: 4.5 },
      memory: { used: 2.75, allocated: 8 },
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
      replicas: [hostReplica("a", "cpu-node", 0, 0)],
      readings: [{ cpu: 0, memory: 0 }],
      expected: {
        cpu: { used: 0, allocated: 0 },
        memory: { used: 0, allocated: 0 },
      },
    },
    {
      name: "independently missing values",
      replicas: [
        hostReplica("a", "cpu-node", 1, 2),
        hostReplica("b", "cpu-node", 2, null),
      ],
      readings: [
        { cpu: 0.2, memory: 0.5 },
        { cpu: null, memory: 1 },
      ],
      expected: {
        cpu: { used: null, allocated: 3 },
        memory: { used: 1.5, allocated: null },
      },
    },
  ])(
    "keeps $name in the CPU-only summary",
    ({ replicas, readings, expected }) => {
      const samples = replicas.flatMap((replica, index) =>
        hostSamples(replica, readings[index].cpu, readings[index].memory),
      );
      expect(
        getEndpointHostResourceSummary({ replicas }, samples, 1000),
      ).toMatchObject(expected);
    },
  );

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
      const replica = hostReplica("a", "node-a", allocated, 4);
      const samples = used === undefined ? [] : hostSamples(replica, used, 1);
      const summary = getEndpointHostResourceSummary(
        { replicas: [replica] },
        samples,
        1000,
      );
      expect(summary?.cpu).toMatchObject({
        allocated: allocated ?? null,
        used: used ?? null,
        percent,
        excessLabel: excessLabel ?? null,
      });
      expect(`${summary?.cpu.usedLabel} / ${summary?.cpu.allocatedLabel}`).toBe(
        shown,
      );
      if (used !== undefined)
        expect(summary?.memory).toMatchObject({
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
