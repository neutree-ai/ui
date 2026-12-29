import { describe, expect, it } from "vitest";
import type { Cluster } from "@/domains/cluster/types";
import {
  makeGpuDevice,
  makeNodeResources,
} from "@/foundation/testing/resource-builders";
import type { ClusterResourceInfo } from "@/foundation/types/resource-types";
import {
  getAcceleratorProductResourceRows,
  isAcceleratorVirtualizationEnabled,
  isAcceleratorVirtualizationSupported,
} from "./accelerator-virtualization";
import {
  getCapabilityAvailability,
  isCapabilityEnabled,
} from "./cluster-capabilities";
import {
  buildSchedulingPatch,
  cordonedDeviceCount,
  cordonRows,
  deviceCordon,
  hasSchedulingConfigChanged,
  missingCordonNodes,
  nodeDeviceCordons,
  nodeScheduling,
  type SchedulingChange,
} from "./device-cordon";

const makeCluster = (overrides: Partial<Cluster> = {}): Cluster =>
  ({
    api_version: "v1",
    kind: "Cluster",
    metadata: { name: "c1", workspace: "default" },
    spec: {
      type: "kubernetes",
      image_registry: "registry",
      config: { kubernetes_config: {} },
    },
    status: null,
    ...overrides,
  }) as Cluster;

describe("cluster device cordons", () => {
  const requirements = {
    cluster_types: ["kubernetes"],
    min_cluster_version: "1.3.1-0",
    requires: ["accelerator_virtualization"],
  };
  const disableNode: SchedulingChange = { kind: "node", action: "disable" };
  const clearDevices: SchedulingChange = {
    kind: "devices",
    cordonedDeviceIDs: [],
  };
  it("updates node and GPU policies independently on the same worker", () => {
    const cluster = makeCluster();
    cluster.spec.nodes = [{ name: "worker", cordon_devices: ["GPU-a"] }];
    const disabled = {
      ...cluster,
      ...buildSchedulingPatch(cluster, "worker", disableNode).values,
    };
    expect(
      hasSchedulingConfigChanged(cluster, disabled, "worker", disableNode),
    ).toBe(true);
    expect(
      hasSchedulingConfigChanged(cluster, disabled, "worker", clearDevices),
    ).toBe(false);
    expect(disabled.spec.nodes).toEqual([
      { name: "worker", disable: true, cordon_devices: ["GPU-a"] },
    ]);
    expect(
      buildSchedulingPatch(disabled, "worker", {
        kind: "node",
        action: "resume",
      }).values.spec.nodes,
    ).toEqual(cluster.spec.nodes);
    expect(
      buildSchedulingPatch(disabled, "worker", clearDevices).values.spec.nodes,
    ).toEqual([{ name: "worker", disable: true, cordon_devices: [] }]);
  });

  it("keeps concurrent edits to other devices when changing one GPU", () => {
    const before = makeCluster();
    before.spec.nodes = [{ name: "worker", cordon_devices: ["GPU-a"] }];
    const disableDevice: SchedulingChange = {
      kind: "device",
      deviceID: "GPU-b",
      disable: true,
    };
    const latest = {
      ...before,
      ...buildSchedulingPatch(before, "worker", disableDevice).values,
    };
    const resumeDevice: SchedulingChange = {
      kind: "device",
      deviceID: "GPU-a",
      disable: false,
    };
    expect(
      hasSchedulingConfigChanged(before, latest, "worker", resumeDevice),
    ).toBe(false);
    expect(
      hasSchedulingConfigChanged(before, latest, "worker", disableDevice),
    ).toBe(true);
    expect(
      hasSchedulingConfigChanged(before, latest, "worker", clearDevices),
    ).toBe(true);
    expect(
      hasSchedulingConfigChanged(before, latest, "worker", disableNode),
    ).toBe(false);
    expect(
      buildSchedulingPatch(latest, "worker", resumeDevice).values.spec.nodes,
    ).toEqual([{ name: "worker", cordon_devices: ["GPU-b"] }]);
    expect(
      buildSchedulingPatch(latest, "worker", disableNode).values.spec.nodes,
    ).toEqual([
      { name: "worker", disable: true, cordon_devices: ["GPU-a", "GPU-b"] },
    ]);
  });

  it("withdraws the request for a removed node without promising to resume scheduling", () => {
    const cluster = makeCluster();
    cluster.spec.nodes = [{ name: "removed", disable: true }];
    expect(nodeScheduling(cluster, "removed").action).toBe("withdraw");
    expect(
      buildSchedulingPatch(cluster, "removed", {
        kind: "node",
        action: "withdraw",
      }).values.spec.nodes,
    ).toEqual([]);
  });

  it.each([
    [false, false, "allowed", "disable"],
    [true, false, "applying", "withdraw"],
    [true, true, "blocked", "resume"],
    [false, true, "applying", undefined],
    [false, undefined, "allowed", "disable"],
  ] as const)(
    "reports node policy %s and observed unschedulable %s",
    (disable, unschedulable, state, action) => {
      const cluster = makeCluster();
      if (disable)
        cluster.spec.nodes = [{ name: "worker", disable, cordon_devices: [] }];
      cluster.status = {
        version: "v1.3.0",
        image: null,
        dashboard_url: null,
        resource_info: {
          allocatable: null,
          available: null,
          node_resources: {
            worker: makeNodeResources({ unschedulable }),
          },
        },
      };
      expect(nodeScheduling(cluster, "worker")).toMatchObject({
        state,
        action,
        excludedFromPlacement: disable || unschedulable === true,
      });
    },
  );
  it("counts blocked cards only for the displayed GPU product", () => {
    const devices = [
      makeGpuDevice("GPU-a", null, {
        product: "Tesla-T4",
        unschedulable: true,
      }),
      makeGpuDevice("GPU-b", null, {
        product: "Tesla-T4",
        unschedulable: false,
      }),
      makeGpuDevice("GPU-c", null, {
        product: "Tesla-A10",
        unschedulable: true,
      }),
    ];
    expect(cordonedDeviceCount(devices, "Tesla-T4")).toBe(1);
  });
  it.each([
    ["v1.3.0", "upgrade"],
    ["v1.3.0+build.2", "upgrade"],
    ["v1.3.1-0", "enabled"],
    ["v1.3.1-rc.1", "enabled"],
    ["", "unknown"],
  ])("checks the observed version %s", (version, expected) => {
    const cluster = makeCluster({
      status: { version, image: null, dashboard_url: null },
    });
    cluster.spec.version = "v1.4.0";
    cluster.spec.accelerator_virtualization = { enabled: true };
    expect(getCapabilityAvailability(cluster, requirements)).toBe(expected);
  });
  it("uses the provider's version floor and virtualization requirement", () => {
    const cluster = makeCluster({
      status: { version: "v1.4.0", image: null, dashboard_url: null },
    });
    expect(isCapabilityEnabled(cluster, "device_cordon")).toBe(true);
    expect(getCapabilityAvailability(cluster)).toBe("hidden");
    expect(getCapabilityAvailability(cluster, requirements)).toBe("disabled");
    const physical = {
      cluster_types: ["kubernetes"],
      min_cluster_version: "1.4.0",
    };
    expect(getCapabilityAvailability(cluster, physical)).toBe("enabled");
    expect(
      getCapabilityAvailability(cluster, {
        ...physical,
        min_cluster_version: "1.4.1",
      }),
    ).toBe("upgrade");
    expect(
      getCapabilityAvailability(cluster, {
        ...physical,
        cluster_types: ["ssh"],
      }),
    ).toBe("hidden");
  });
  it("allows only withdrawal when a node reports multiple accelerator types", () => {
    const cluster = makeCluster();
    cluster.spec.accelerator_virtualization = { enabled: true };
    cluster.spec.nodes = [{ name: "worker", cordon_devices: ["GPU-a"] }];
    cluster.status = {
      version: "v1.4.0",
      image: null,
      dashboard_url: null,
      resource_info: {
        allocatable: null,
        available: null,
        node_resources: {
          worker: makeNodeResources({
            allocatable: {
              cpu: 8,
              memory: 16,
              accelerator_groups: {
                nvidia_gpu: { quantity: 2, product_groups: { "Tesla-T4": 2 } },
                amd_gpu: { quantity: 1, product_groups: null },
              },
            },
            devices: [
              makeGpuDevice("GPU-a", null, { unschedulable: true }),
              makeGpuDevice("GPU-b", null, { unschedulable: false }),
            ],
          }),
        },
      },
    };
    const catalog = { nvidia_gpu: { device_cordon: requirements } };
    expect(
      nodeDeviceCordons(cluster, "worker", catalog).editableDeviceIDs,
    ).toEqual(["GPU-a"]);
  });
  it("limits choices to owned or available cards and keeps detached nodes restorable", () => {
    const cluster = makeCluster();
    cluster.spec.nodes = [
      { name: "lost", cordon_devices: ["GPU-x"] },
      { name: "empty", cordon_devices: ["GPU-y"] },
      { name: "worker", cordon_devices: ["GPU-a", "GPU-missing"] },
    ];
    cluster.status = {
      version: "v1.3.1",
      image: null,
      dashboard_url: null,
      resource_info: {
        allocatable: null,
        available: null,
        node_resources: {
          empty: makeNodeResources({ devices: [] }),
          worker: makeNodeResources({
            allocatable: {
              cpu: 8,
              memory: 16,
              accelerator_groups: {
                custom_gpu: { quantity: 4, product_groups: null },
              },
            },
            devices: [
              makeGpuDevice("GPU-a", null, { unschedulable: true, order: 1 }),
              makeGpuDevice("GPU-b", null, { unschedulable: false, order: 0 }),
              makeGpuDevice("external", null, { unschedulable: true }),
              makeGpuDevice("unknown"),
            ],
          }),
        },
      },
    };
    const catalog = { custom_gpu: { device_cordon: requirements } };
    expect(nodeDeviceCordons(cluster, "worker", catalog).notice?.state).toBe(
      "disabled",
    );
    cluster.spec.accelerator_virtualization = { enabled: true };
    expect(nodeDeviceCordons(cluster, "worker").editableDeviceIDs).toEqual([
      "GPU-a",
      "GPU-missing",
    ]);
    expect(
      nodeDeviceCordons(cluster, "worker", {
        nvidia_gpu: { device_cordon: requirements },
      }).editableDeviceIDs,
    ).toEqual(["GPU-a", "GPU-missing"]);
    expect(
      nodeDeviceCordons(cluster, "worker", catalog).editableDeviceIDs.sort(),
    ).toEqual(["GPU-a", "GPU-b", "GPU-missing"]);
    expect(
      cordonRows(cluster, "worker").map(({ uuid, gpu }) => [uuid, gpu?.index]),
    ).toEqual([
      ["GPU-b", 0],
      ["GPU-a", 1],
      ["external", 3],
      ["unknown", 4],
      ["GPU-missing", undefined],
    ]);
    expect(nodeDeviceCordons(cluster, "empty").editableDeviceIDs).toEqual([
      "GPU-y",
    ]);
    expect(missingCordonNodes(cluster)).toEqual(["lost"]);
    cluster.spec.type = "ssh";
    expect(getCapabilityAvailability(cluster, requirements)).toBe("hidden");
  });
  it("restores one node without touching other policies, router settings, or credentials", () => {
    const cluster = makeCluster();
    cluster.id = 8;
    cluster.metadata.update_timestamp = "2026-12-16T10:00:00+00:00";
    cluster.spec.config.kubernetes_config = {
      kubeconfig: "",
      router: { replicas: 2 },
    };
    cluster.spec.nodes = [
      { name: "other", cordon_devices: ["GPU-b"] },
      { name: "worker", cordon_devices: ["GPU-a"] },
    ];
    const { url, values } = buildSchedulingPatch(
      cluster,
      "worker",
      clearDevices,
    );
    expect(values.spec.nodes).toEqual([
      { name: "other", cordon_devices: ["GPU-b"] },
    ]);
    expect(values.spec.config.kubernetes_config).toEqual({
      router: { replicas: 2 },
    });
    expect(
      new URLSearchParams(url.split("?")[1]).get("metadata->>update_timestamp"),
    ).toBe(`eq.${cluster.metadata.update_timestamp}`);
    const latest = { ...cluster, ...values };
    expect(
      hasSchedulingConfigChanged(cluster, latest, "worker", clearDevices),
    ).toBe(true);
    expect(
      hasSchedulingConfigChanged(cluster, latest, "other", clearDevices),
    ).toBe(false);
    expect(
      buildSchedulingPatch(latest, "other", clearDevices).values.spec.nodes,
    ).toEqual([]);
  });
  it.each([
    { requested: true, unschedulable: true, state: "blocked" },
    { requested: true, unschedulable: false, state: "applying" },
    { requested: false, unschedulable: true, state: "applying" },
    { requested: false, unschedulable: false, state: "allowed" },
    { requested: true, unschedulable: undefined, state: "applying" },
    { requested: false, unschedulable: null, state: "allowed" },
  ])(
    "shows $state for cordon=$requested and unschedulable=$unschedulable",
    ({ requested, unschedulable, state }) => {
      const card = makeGpuDevice("GPU-a", null, { unschedulable });
      const selected = requested ? [card.uuid] : [];
      expect(deviceCordon(card, selected, []).state).toBe(state);
    },
  );
  it("keeps a GPU read-only while restoration is pending", () => {
    const card = makeGpuDevice("GPU-a", null, { unschedulable: true });
    expect(deviceCordon(card, [], []).editable).toBe(false);
  });
});

const t4Pool = (
  quantity: number,
  virtualization?: { memory_mib: number; core_units: number },
  productGroups: Record<string, number> | null = null,
) => ({
  cpu: 16,
  memory: 64,
  accelerator_groups: {
    nvidia_gpu: {
      quantity,
      product_groups: productGroups,
      products: virtualization
        ? { "Tesla-T4": { quantity, virtualization } }
        : {},
    },
  },
});

const t4Row = (overrides: Record<string, number>) => ({
  acceleratorType: "nvidia_gpu",
  product: "Tesla-T4",
  quantity: 3,
  availableQuantity: 3,
  ...overrides,
});

describe("cluster accelerator virtualization helpers", () => {
  it.each([
    [undefined, false],
    [{ enabled: true }, true],
  ])("reads accelerator virtualization %j as enabled: %s", (av, enabled) => {
    const cluster = makeCluster();
    cluster.spec.accelerator_virtualization = av;
    expect(isAcceleratorVirtualizationEnabled(cluster)).toBe(enabled);
  });

  it.each([
    ["v1.0.1", false],
    ["v1.0.2", true],
    ["v1.1.0", true],
    ["v1.2.0", true],
    [null, false],
  ])("supports accelerator virtualization on %s: %s", (version, supported) => {
    expect(isAcceleratorVirtualizationSupported(version)).toBe(supported);
  });

  it("builds accelerator product resource rows from virtualized product pools", () => {
    const resourceInfo = {
      accelerator_metadata: {
        nvidia_gpu: { products: { "Tesla-T4": { memory_total_mib: 15360 } } },
      },
      allocatable: t4Pool(
        3,
        { memory_mib: 46080, core_units: 300 },
        { "Tesla-T4": 3 },
      ),
      available: t4Pool(
        3,
        { memory_mib: 33792, core_units: 240 },
        { "Tesla-T4": 3 },
      ),
      node_resources: null,
    } as ClusterResourceInfo;

    expect(getAcceleratorProductResourceRows(resourceInfo)).toEqual([
      t4Row({
        memoryTotalMiB: 15360,
        allocatableMemoryMiB: 46080,
        availableMemoryMiB: 33792,
        allocatableCoreUnits: 300,
        availableCoreUnits: 240,
      }),
    ]);
  });

  it("rounds fallback per-card memory up to whole MiB", () => {
    const pool = t4Pool(3, { memory_mib: 100, core_units: 300 });
    const resourceInfo = {
      accelerator_metadata: null,
      allocatable: pool,
      available: pool,
      node_resources: null,
    } as ClusterResourceInfo;

    expect(getAcceleratorProductResourceRows(resourceInfo)).toEqual([
      t4Row({
        memoryTotalMiB: 34,
        allocatableMemoryMiB: 100,
        availableMemoryMiB: 100,
        allocatableCoreUnits: 300,
        availableCoreUnits: 300,
      }),
    ]);
  });

  it("falls back to product groups and device pools for non-virtualized resources", () => {
    const resourceInfo = {
      accelerator_metadata: null,
      allocatable: t4Pool(3, undefined, { "Tesla-T4": 3 }),
      available: t4Pool(2, undefined, { "Tesla-T4": 2 }),
      node_resources: {
        "node-a": makeNodeResources({
          devices: [
            makeGpuDevice("GPU-1"),
            makeGpuDevice("GPU-2", { memory_mib: 0, core_units: 0 }),
          ],
        }),
      },
    } as ClusterResourceInfo;

    expect(getAcceleratorProductResourceRows(resourceInfo)).toEqual([
      t4Row({
        availableQuantity: 2,
        memoryTotalMiB: 15360,
        allocatableMemoryMiB: 30720,
        availableMemoryMiB: 15360,
        allocatableCoreUnits: 200,
        availableCoreUnits: 100,
      }),
    ]);
  });
});
