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
  blockedCount,
  cordonAvailability,
  cordonChoices,
  cordonRows,
  cordonUpdate,
  deviceCordon,
  missingCordonNodes,
  nodeScheduling,
  selectionChanged,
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
  it("updates node and GPU policies independently on the same worker", () => {
    const cluster = makeCluster();
    cluster.spec.nodes = [{ name: "worker", cordon_devices: ["GPU-a"] }];
    const disabled = {
      ...cluster,
      ...cordonUpdate(cluster, "worker", true).values,
    };
    expect(selectionChanged(cluster, disabled, "worker")).toBe(true);
    expect(disabled.spec.nodes).toEqual([
      { name: "worker", disable: true, cordon_devices: ["GPU-a"] },
    ]);
    expect(cordonUpdate(disabled, "worker", false).values.spec.nodes).toEqual(
      cluster.spec.nodes,
    );
    expect(cordonUpdate(disabled, "worker", []).values.spec.nodes).toEqual([
      { name: "worker", disable: true, cordon_devices: [] },
    ]);
  });

  it.each([
    [false, false, "allowed", true],
    [true, false, "applying", true],
    [true, true, "blocked", true],
    [false, true, "applying", false],
    [false, undefined, "unknown", false],
  ] as const)(
    "reports node policy %s and observed unschedulable %s",
    (disable, unschedulable, state, editable) => {
      const cluster = makeCluster();
      if (disable)
        cluster.spec.nodes = [{ name: "worker", disable, cordon_devices: [] }];
      cluster.status = {
        version: "v1.4.0",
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
        editable,
      });
    },
  );
  it("counts blocked cards only for the displayed GPU product", () => {
    const devices = [
      makeGpuDevice("GPU-a", null, { product: "Tesla-T4", usable: false }),
      makeGpuDevice("GPU-b", null, { product: "Tesla-T4", usable: true }),
      makeGpuDevice("GPU-c", null, { product: "Tesla-A10", usable: false }),
    ];
    expect(blockedCount(devices, "Tesla-T4")).toBe(1);
  });
  it.each([
    ["v1.3.0", "upgrade"],
    ["v1.3.0+build.2", "upgrade"],
    ["v1.3.1-rc.1", "enabled"],
    ["", "unknown"],
  ])("checks the observed version %s", (version, expected) => {
    const cluster = makeCluster({
      status: { version, image: null, dashboard_url: null },
    });
    cluster.spec.version = "v1.4.0";
    cluster.spec.accelerator_virtualization = { enabled: true };
    expect(cordonAvailability(cluster)).toBe(expected);
  });
  it("limits choices to owned or available cards and keeps detached nodes restorable", () => {
    const cluster = makeCluster();
    cluster.spec.nodes = [
      { name: "lost", cordon_devices: ["GPU-x"] },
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
          worker: makeNodeResources({
            devices: [
              makeGpuDevice("GPU-a", null, { usable: false, order: 1 }),
              makeGpuDevice("GPU-b", null, { usable: true, order: 0 }),
              makeGpuDevice("external", null, { usable: false }),
              makeGpuDevice("unknown"),
            ],
          }),
        },
      },
    };
    expect(cordonChoices(cluster, "worker")).toEqual([
      "GPU-b",
      "GPU-a",
      "GPU-missing",
    ]);
    expect(
      cordonRows(cluster, "worker").map(({ uuid, gpu }) => [uuid, gpu?.index]),
    ).toEqual([
      ["GPU-b", 0],
      ["GPU-a", 1],
      ["external", 3],
      ["unknown", 4],
      ["GPU-missing", undefined],
    ]);
    expect(missingCordonNodes(cluster)).toEqual(["lost"]);
    expect(cordonAvailability(cluster)).toBe("disabled");
    cluster.spec.type = "ssh";
    expect(cordonAvailability(cluster)).toBe("hidden");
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
    const { url, values } = cordonUpdate(cluster, "worker", []);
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
    expect(selectionChanged(cluster, latest, "worker")).toBe(true);
    expect(selectionChanged(cluster, latest, "other")).toBe(false);
    expect(cordonUpdate(latest, "other", []).values.spec.nodes).toEqual([]);
  });
  it.each([
    { requested: true, usable: false, state: "blocked" },
    { requested: true, usable: true, state: "applying" },
    { requested: false, usable: false, state: "applying" },
    { requested: false, usable: true, state: "allowed" },
    { requested: true, usable: undefined, state: "unknown" },
    { requested: false, usable: null, state: "unknown" },
  ])(
    "shows $state for cordon=$requested and usable=$usable",
    ({ requested, usable, state }) => {
      const card = makeGpuDevice("GPU-a", null, { usable });
      const selected = requested ? [card.uuid] : [];
      expect(deviceCordon(card, selected, []).state).toBe(state);
    },
  );
  it("keeps a GPU read-only while the scheduler is restoring it", () => {
    const card = makeGpuDevice("GPU-a", null, { usable: false });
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
