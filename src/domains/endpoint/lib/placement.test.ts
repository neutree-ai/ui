import { describe, expect, it } from "vitest";
import { makeEndpoint } from "@/domains/endpoint/testing/builders";
import type { EndpointClusterRef } from "@/domains/endpoint/types";
import {
  groupPlacementDevices,
  nodeLabelChoices,
  normalizePlacement,
  placementDetails,
  placementDevices,
  selectedPoolCapacity,
  toggleDevice,
} from "./placement";

const labels = { node_selector: { pool: "blue" } };
const busy = {
  uuid: "card-a",
  product: "L20",
  health: true,
  allocatable: { memory_mib: 40960, core_units: 100 },
  available: { memory_mib: 0, core_units: 0 },
};
const nodes = {
  worker: {
    allocatable: null,
    available: { cpu: 2, memory: 8, accelerator_groups: null },
    devices: [busy, { ...busy, uuid: "card-b" }],
  },
};
const cluster: EndpointClusterRef = {
  metadata: makeEndpoint().metadata,
  spec: { type: "kubernetes", accelerator_virtualization: { enabled: true } },
  status: { version: "v1.3.0" },
};
const requirements = {
  cluster_types: ["kubernetes"],
  min_cluster_version: "v1.3.0",
  requires: ["accelerator_virtualization"],
};
const capabilities = { nvidia_gpu: { device_placement: requirements } };
const resources = {
  cpu: 2,
  memory: 4,
  gpu: 1,
  accelerator: { type: "nvidia_gpu", product: "L20" },
};

describe("endpoint placement", () => {
  it("offers devices with placement support alone, not cordon support", () => {
    const cordonOnly = { nvidia_gpu: { device_cordon: requirements } };
    expect(
      placementDevices(cluster, resources, nodes, null, cordonOnly),
    ).toEqual([]);
    expect(
      placementDevices(cluster, resources, nodes, null, capabilities),
    ).toMatchObject([
      { node: "worker", id: "card-a", unavailable: false },
      { node: "worker", id: "card-b", unavailable: false },
    ]);
  });

  it("retains a blocked selection for removal without counting it as capacity", () => {
    const inventory = {
      worker: {
        ...nodes.worker,
        devices: [{ ...busy, unschedulable: true }, nodes.worker.devices[1]],
      },
    };
    const selection = {
      device_selector: [{ node: "worker", ids: ["card-a", "card-b"] }],
    };
    const devices = placementDevices(
      { ...cluster, status: { version: "v1.4.0" } },
      resources,
      inventory,
      selection,
      capabilities,
    );
    expect(devices.find((device) => device.id === "card-a")).toMatchObject({
      selected: true,
      unavailable: true,
    });
    expect(
      selectedPoolCapacity(inventory, selection)?.worker.devices?.map(
        (device) => device.uuid,
      ),
    ).toEqual(["card-b"]);
  });

  it("shows Kubernetes defaults but omits an unconfigured or static cluster without placement support", () => {
    expect(placementDetails(null, "kubernetes")).toEqual({
      labels: [],
      groups: [],
    });
    expect(placementDetails(null, "ssh")).toBeNull();
    expect(placementDetails(undefined)).toBeNull();
  });

  it("keeps configured labels and candidate devices when runtime data is unavailable", () => {
    const groups = [
      { node: "node-b", ids: ["gpu-2", "gpu-1"] },
      { node: "node-a", ids: ["gpu-3"] },
    ];
    expect(
      placementDetails({
        node_selector: { batch: "" },
        device_selector: groups,
      }),
    ).toEqual({
      labels: [["batch", ""]],
      groups: [
        { node: "node-a", ids: ["gpu-3"] },
        { node: "node-b", ids: ["gpu-1", "gpu-2"] },
      ],
    });
    expect(groups[0].ids).toEqual(["gpu-2", "gpu-1"]);
  });
  const inventory = {
    worker: {
      ...nodes.worker,
      labels: {
        zone: "a",
        rack: "west",
        "kubernetes.io/hostname": "worker",
        pool: "blue",
        batch: "",
      },
    },
    other: {
      ...nodes.worker,
      devices: [{ ...busy, uuid: "card-c" }],
      labels: {
        zone: "b",
        rack: "east",
        pool: "blue",
      },
    },
  };

  it("limits replacement values by the other labels and counts unique nodes", () => {
    const selector = {
      zone: "a",
      rack: "east",
    };
    const zones = nodeLabelChoices(inventory, selector, "zone");
    expect(zones.keys).toEqual(["batch", "pool", "rack", "zone"]);
    expect(zones.values).toEqual([["b", 1]]);
    expect(zones.matches).toEqual([]);
    expect(nodeLabelChoices(inventory, {}, "pool").values).toEqual([
      ["blue", 2],
    ]);
    expect(nodeLabelChoices(inventory, { batch: "" }, "batch")).toMatchObject({
      matches: ["worker"],
      values: [["", 1]],
      complete: true,
    });
  });

  it("excludes nodes with a known empty label set from a filtered pool", () => {
    const empty = { worker: { ...nodes.worker, labels: {} } };
    expect(nodeLabelChoices(empty, labels.node_selector, "pool")).toMatchObject(
      {
        complete: true,
        matches: [],
      },
    );
    expect(selectedPoolCapacity(empty, labels)).toEqual({});
  });

  it("retains the old inventory when a label snapshot has not arrived", () => {
    expect(nodeLabelChoices(nodes, labels.node_selector, "pool").complete).toBe(
      false,
    );
    expect(selectedPoolCapacity(nodes, labels)).toEqual(nodes);
  });

  it("keeps selected devices visible when node labels exclude them and checks only the intersection", () => {
    const selector = { node_selector: { zone: "b" } };
    const filtered = selectedPoolCapacity(inventory, selector);
    expect(filtered).toEqual({ other: inventory.other });
    const selection = toggleDevice(selector, "worker", "card-a");
    expect(selectedPoolCapacity(inventory, selection)).toEqual({});
    const devices = placementDevices(
      cluster,
      resources,
      inventory,
      selection,
      capabilities,
    );
    expect(devices.map((option) => option.id)).toEqual(["card-c", "card-a"]);
    expect(devices[1]).toMatchObject({
      excluded: true,
      selected: true,
      unavailable: false,
      busy: true,
    });
    expect(groupPlacementDevices(devices, "CARD-A", true)).toEqual([
      ["worker", { selected: 1, total: 1, visible: [devices[1]] }],
    ]);
    const combined = toggleDevice(selection, "other", "card-c");
    expect(
      Object.keys(selectedPoolCapacity(inventory, combined) ?? {}),
    ).toEqual(["other"]);
  });
  it("preserves labels while adding and removing devices across nodes", () => {
    const first = toggleDevice(labels, "worker", "card-a");
    const both = toggleDevice(first, "other", "card-b");
    expect(both).toEqual({
      ...labels,
      device_selector: [
        { node: "worker", ids: ["card-a"] },
        { node: "other", ids: ["card-b"] },
      ],
    });
    expect(toggleDevice(first, "worker", "card-a")).toEqual(labels);
    expect(
      normalizePlacement({ node_selector: {}, device_selector: [] }),
    ).toBeNull();
  });

  it("keeps observed availability when filtering a manual device pool", () => {
    const selection = toggleDevice(labels, "worker", "card-a");
    const pool = selectedPoolCapacity(nodes, selection);
    expect(pool?.worker.available).toEqual(nodes.worker.available);
    expect(pool?.worker.devices).toEqual([busy]);
    expect(busy.available.memory_mib).toBe(0);
    expect(
      placementDevices(cluster, resources, nodes, selection, capabilities)[0],
    ).toMatchObject({
      id: "card-a",
      selected: true,
      unavailable: false,
    });
  });

  it("keeps missing devices removable without placement requirements", () => {
    const selected = toggleDevice(labels, "other", "missing");
    expect(
      placementDevices(cluster, resources, nodes, selected, undefined),
    ).toEqual([
      { node: "other", id: "missing", selected: true, unavailable: true },
    ]);
  });
});
