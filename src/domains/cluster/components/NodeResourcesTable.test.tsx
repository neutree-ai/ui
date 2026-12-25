import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { kubernetesCluster } from "@/domains/cluster/testing/visual-fixtures";
import {
  makeGpuDevice,
  makeNodeResources,
  makeResourceInfo,
} from "@/foundation/testing/resource-builders";
import { NodeResourcesTable } from "./NodeResourcesTable";

const t = (key: string, options?: Record<string, unknown>) => {
  if (key === "clusters.actions.toggleNodeDevices") {
    return `${options?.nodeName} localized devices`;
  }

  if (key === "clusters.fields.cardUsageSummary") {
    return `${options?.product} · ${options?.used} in use · ${options?.total} total`;
  }

  return key;
};

describe("NodeResourcesTable", () => {
  it("offers label editing only in actions on a CPU node below the scheduling version gate", () => {
    const cluster = structuredClone(kubernetesCluster);
    const nodes = {
      worker: {
        ...makeNodeResources({}),
        uid: "one",
        labels: { "neutree.ai/team": "nlp" },
      },
    };
    if (!cluster.status) throw new Error("Expected cluster status");
    cluster.status.version = "v1.3.0";
    cluster.status.resource_info = {
      allocatable: null,
      available: null,
      node_resources: nodes,
    };
    const table = (canEdit: boolean) => (
      <NodeResourcesTable
        cluster={cluster}
        nodeResources={nodes}
        canEdit={canEdit}
        acceleratorTypes={[]}
        t={t}
      />
    );
    const { rerender } = render(table(true));
    screen.getByRole("columnheader", { name: "table.actions" });
    const action = screen.getByRole("button", {
      name: "clusters.nodeLabels.edit",
    });
    expect(screen.getByText("neutree.ai/team=nlp").closest("td")).not.toBe(
      action.closest("td"),
    );
    expect(screen.queryByText("clusters.cordon.disableNode")).toBeNull();
    rerender(table(false));
    expect(
      screen.queryByRole("columnheader", { name: "table.actions" }),
    ).toBeNull();
    screen.getByText("neutree.ai/team=nlp");
  });

  it("shows node device resource pools under the expanded node", () => {
    render(
      <NodeResourcesTable
        nodeResources={{
          "node-a": {
            labels: {
              "kubernetes.io/hostname": "host-a",
              "neutree.ai/pool": "blue",
            },
            allocatable: makeResourceInfo(16, 64, {
              "Tesla-T4": { quantity: 1 },
            }),
            available: makeResourceInfo(12, 48, {
              "Tesla-T4": { quantity: 1 },
            }),
            devices: [
              makeGpuDevice("GPU-1", { memory_mib: 7680, core_units: 50 }),
            ],
          },
          "node-b": makeNodeResources({
            devices: [
              {
                uuid: "GPU-2",
                product: "Tesla-A10",
                health: false,
              },
            ],
          }),
        }}
        acceleratorTypes={["nvidia_gpu"]}
        cluster={kubernetesCluster}
        t={t}
      />,
    );

    screen.getByRole("columnheader", { name: "common.fields.labels" });
    const labelCell = screen.getByRole("cell", {
      name: /kubernetes.io\/hostname=host-a/,
    });
    within(labelCell).getByText("neutree.ai/pool=blue");
    expect(within(labelCell).queryByText("node-a")).toBeNull();
    screen.getByText("Tesla-T4 · 0 in use · 1 total");
    expect(screen.queryByText("GPU-2")).toBeNull();

    const row = screen.getByTestId("gpu-inventory-row");
    within(row).getByText("clusters.fields.gpuNumber 1");
    within(row).getByText("clusters.options.healthy");
    within(row).getByText("observations.endpointAllocationUnavailable");
    expect(row.textContent).toContain("7.5");
    expect(row.textContent).toContain("7.5 / 15.0 GiB");
    expect(row.textContent).not.toContain("observations.endpoints");
    expect(
      within(row).getByRole("button", {
        name: "clusters.fields.gpuNumber 1 clusters.actions.copyUuid",
      }),
    );

    fireEvent.click(
      screen.getByRole("button", { name: "node-a localized devices" }),
    );
    expect(screen.queryByTestId("gpu-inventory-row")).toBeNull();
  });

  it("shows each node's L1 KV-Cache usage", () => {
    render(
      <NodeResourcesTable
        nodeResources={{
          "node-a": {
            allocatable: { cpu: 16, memory: 64, accelerator_groups: null },
            available: { cpu: 12, memory: 48, accelerator_groups: null },
            devices: [],
          },
        }}
        l1CacheByNode={{
          "node-a": {
            usedGiB: 12.5,
            capacityGiB: 32.0,
          },
        }}
        acceleratorTypes={[]}
        t={t}
      />,
    );

    screen.getByText("observations.l1KvCache 12.5 / 32.0 GiB");
    screen.getByText("39%");
  });

  it("uses the shared empty value when L1 usage is not reported", () => {
    render(
      <NodeResourcesTable
        nodeResources={{
          "node-a": {
            allocatable: { cpu: 16, memory: 64, accelerator_groups: null },
            available: { cpu: 12, memory: 48, accelerator_groups: null },
            devices: [],
          },
        }}
        l1CacheByNode={{
          "node-a": { usedGiB: null, capacityGiB: 32 },
        }}
        acceleratorTypes={[]}
        t={t}
      />,
    );

    const cache = screen.getByTestId("node-l1-cache-bar");
    expect(within(cache).getAllByTestId("empty-value")).toHaveLength(2);
  });

  it("renders the expanded GPU devices as cards when selected", () => {
    render(
      <NodeResourcesTable
        nodeResources={{
          "node-a": {
            allocatable: makeResourceInfo(16, 64, {
              "Tesla-T4": { quantity: 1 },
            }),
            available: makeResourceInfo(12, 48, {
              "Tesla-T4": { quantity: 1 },
            }),
            devices: [
              makeGpuDevice("GPU-1", { memory_mib: 7680, core_units: 50 }),
            ],
          },
        }}
        acceleratorTypes={["nvidia_gpu"]}
        gpuView="cards"
        t={t}
      />,
    );

    screen.getByTestId("gpu-inventory-card");
    expect(screen.queryByTestId("gpu-inventory-row")).toBeNull();
    expect(screen.queryByTestId("gpu-observation-product")).toBeNull();
  });

  it("keeps the product visible when devices on one node use different models", () => {
    render(
      <NodeResourcesTable
        nodeResources={{
          "node-a": {
            allocatable: makeResourceInfo(16, 64, {
              "Tesla-T4": { quantity: 1 },
              "Tesla-A10": { quantity: 1 },
            }),
            available: makeResourceInfo(12, 48, {
              "Tesla-T4": { quantity: 1 },
              "Tesla-A10": { quantity: 1 },
            }),
            devices: [
              makeGpuDevice(
                "GPU-1",
                { memory_mib: 7680, core_units: 50 },
                { product: "Tesla-T4" },
              ),
              makeGpuDevice(
                "GPU-2",
                { memory_mib: 7680, core_units: 50 },
                { product: "Tesla-A10" },
              ),
            ],
          },
        }}
        acceleratorTypes={["nvidia_gpu"]}
        gpuView="cards"
        t={t}
      />,
    );

    expect(screen.getAllByTestId("gpu-observation-product")).toHaveLength(2);
  });
});
