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
  getEndpointRuntimeResourceRows,
  resolveReplicaSelection,
} from "./resource-status";

describe("endpoint resource status helpers", () => {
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
    { allocated: 1.5, total: 16, percent: 9.375 },
    { allocated: 0, total: 16, percent: 0 },
    { allocated: undefined, total: 16, percent: null },
    { allocated: 1.5, total: undefined, percent: null },
  ])(
    "shows reservation $allocated against node capacity $total",
    ({ allocated, total, percent }) => {
      const rows = getEndpointRuntimeResourceRows(
        {
          replicas: [
            {
              instance_id: "replica-a",
              node_id: "node-a",
              cpu_cores: allocated,
              memory_gib: 2,
            },
          ],
        },
        {
          allocatable: null,
          available: null,
          node_resources:
            total === undefined
              ? null
              : {
                  "node-a": {
                    allocatable: {
                      cpu: total,
                      memory: 64,
                      accelerator_groups: null,
                    },
                    available: null,
                  },
                },
        },
      );
      expect(rows[0].cpu).toMatchObject({
        allocated: allocated ?? null,
        total: total ?? null,
        percent,
      });
      if (total !== undefined) {
        expect(rows[0].memory).toMatchObject({
          allocated: 2,
          total: 64,
          percent: 3.125,
        });
      }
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
