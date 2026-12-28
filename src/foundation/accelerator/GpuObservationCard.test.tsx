import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { GpuAllocation } from "@/foundation/accelerator/accelerator-observations";
import { useIsTruncated } from "@/foundation/hooks/use-is-truncated";
import { makeAcceleratorSample as sample } from "@/foundation/testing/resource-builders";
import { EMPTY_VALUE } from "@/foundation/type/EmptyValue";
import {
  GpuObservationCard,
  GpuObservationTableHeader,
} from "./GpuObservationCard";

const device = {
  node: "node",
  uuid: "gpu",
  index: 0,
  product: "T4",
  totalMiB: 15360,
  allocatedMiB: 15360,
  coreUnits: 50,
  healthy: true,
};

const allocation: GpuAllocation = {
  endpoint: "instance",
  model: "model",
  workspace: "default",
  node: "node",
  uuid: "gpu",
  replica: "pod",
  instance: "pod",
  memoryMiB: 15360,
  modelWeightsMiB: 2048,
  kvCacheCapacityMiB: 8192,
};

const card = (
  props: Partial<Parameters<typeof GpuObservationCard>[0]> = {},
) => (
  <MemoryRouter>
    <TooltipProvider>
      <GpuObservationCard
        device={device}
        samples={[]}
        allocations={[allocation]}
        {...props}
      />
    </TooltipProvider>
  </MemoryRouter>
);

describe("GPU observation row", () => {
  it("uses the merged inventory table columns", () => {
    render(<GpuObservationTableHeader variant="inventory" />);

    screen.getByText("clusters.fields.gpuNumber");
    screen.getByText("clusters.fields.health");
    screen.getByText("observations.vramAllocation");
    screen.getByText("observations.actualVramUsage");
    screen.getByText("observations.computeShare");
    screen.getByText("observations.deviceUtilization");
  });

  it("keeps inventory table readings aligned with the cards", () => {
    render(
      card({
        variant: "inventory",
        device: {
          ...device,
          coreUnits: 100,
          availableCoreUnits: 40,
        },
        samples: [
          sample("neutree_accelerator_memory_total_bytes", 16 * 1024 ** 3),
          sample("neutree_accelerator_memory_used_bytes", 8 * 1024 ** 3),
          sample("neutree_accelerator_utilization_ratio", 0.5),
        ],
      }),
    );

    const row = screen.getByTestId("gpu-inventory-row");
    expect(row.textContent).toContain("15.0 / 16.0 GiB");
    expect(row.textContent).toContain("60 / 100");
    within(row).getByText("50%");
    expect(
      within(row).getByTestId("gpu-actual-usage-legend").textContent,
    ).toContain("8.0 GiB");
    expect(within(row).queryByText("observations.actualVramUsage")).toBeNull();
    within(row).getByRole("progressbar", {
      name: "observations.computeAllocation",
    });
    within(row).getByRole("progressbar", {
      name: "observations.deviceUtilization",
    });
  });

  // A lone Endpoint without a reading must not show the device's as its own.
  it.each([
    { name: "within", usedGiB: 6, hasMarker: true },
    { name: "over", usedGiB: 9, hasMarker: true },
    { name: "without a reading of", usedGiB: null, hasMarker: false },
  ])(
    "keeps the whole-card tick and explains an Endpoint $name its reservation",
    async ({ usedGiB, hasMarker }) => {
      render(
        card({
          variant: "inventory",
          display: "cards",
          allocations: [{ ...allocation, memoryMiB: 8 * 1024 }],
          samples: [
            sample("neutree_accelerator_memory_total_bytes", 15 * 1024 ** 3),
            sample("neutree_accelerator_memory_used_bytes", 11 * 1024 ** 3),
            ...(usedGiB == null
              ? []
              : [
                  sample(
                    "neutree_endpoint_replica_accelerator_memory_used_bytes",
                    usedGiB * 1024 ** 3,
                    { endpoint: "instance", replica: "pod" },
                  ),
                ]),
          ],
        }),
      );
      const row = screen.getByTestId("gpu-inventory-card");

      fireEvent.focus(
        within(row).getByRole("button", { name: /^instance, 8\.0 GiB/ }),
      );

      within(row).getByTestId("gpu-card-actual-marker");
      expect(
        within(row).queryByTestId("endpoint-segment-actual-marker"),
      ).toBeNull();
      expect(
        within(row).queryByTestId("endpoint-segment-weights-pattern"),
      ).toBeNull();

      const tooltip = await screen.findByTestId("endpoint-allocation-preview");
      within(tooltip).getByTestId("endpoint-allocation-usage");
      within(tooltip).getByTestId("endpoint-usage-scale");
      expect(
        within(tooltip).queryAllByTestId("endpoint-usage-actual-marker"),
      ).toHaveLength(hasMarker ? 1 : 0);
      expect(
        within(tooltip).queryAllByTestId("actual-marker-legend"),
      ).toHaveLength(hasMarker ? 1 : 0);
      expect(
        within(tooltip).queryAllByText("observations.noMeasurement"),
      ).toHaveLength(usedGiB == null ? 1 : 0);
    },
  );

  it("falls back between focus and pointer without losing the active tick", async () => {
    const allocationA = {
      ...allocation,
      endpoint: "sample-a",
      replica: "pod-a",
      instance: "pod-a",
      memoryMiB: 10 * 1024,
    };
    const allocationB = {
      ...allocation,
      endpoint: "sample-b",
      replica: "pod-b",
      instance: "pod-b",
      memoryMiB: 8 * 1024,
    };
    render(
      card({
        variant: "inventory",
        display: "cards",
        allocations: [allocationA, allocationB],
        samples: [
          sample("neutree_accelerator_memory_total_bytes", 32 * 1024 ** 3),
          sample("neutree_accelerator_memory_used_bytes", 21 * 1024 ** 3),
          sample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            6 * 1024 ** 3,
            { endpoint: "sample-a", replica: "pod-a" },
          ),
          sample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            5 * 1024 ** 3,
            { endpoint: "sample-b", replica: "pod-b" },
          ),
        ],
      }),
    );
    const row = screen.getByTestId("gpu-inventory-card");
    const buttonA = within(row).getByRole("button", {
      name: /^sample-a, 10\.0 GiB/,
    });
    const buttonB = within(row).getByRole("button", {
      name: /^sample-b, 8\.0 GiB/,
    });

    fireEvent.focus(buttonA);
    expect(
      (await screen.findByTestId("endpoint-allocation-preview")).textContent,
    ).toContain("sample-a");

    fireEvent.pointerEnter(buttonB);
    await waitFor(() => {
      expect(screen.getAllByTestId("endpoint-allocation-preview")).toHaveLength(
        1,
      );
      expect(
        screen.getByTestId("endpoint-allocation-preview").textContent,
      ).toContain("sample-b");
    });

    fireEvent.pointerLeave(buttonB);
    fireEvent.pointerEnter(screen.getByTestId("endpoint-allocation-preview"));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(
      screen.getByTestId("endpoint-allocation-preview").textContent,
    ).toContain("sample-b");
    fireEvent.pointerLeave(screen.getByTestId("endpoint-allocation-preview"));
    await waitFor(() => {
      expect(
        screen.getByTestId("endpoint-allocation-preview").textContent,
      ).toContain("sample-a");
    });

    fireEvent.pointerEnter(buttonB);
    fireEvent.blur(buttonA);
    await waitFor(() => {
      expect(
        screen.getByTestId("endpoint-allocation-preview").textContent,
      ).toContain("sample-b");
    });

    fireEvent.pointerLeave(buttonB);
    await waitFor(() => {
      expect(screen.queryByTestId("endpoint-allocation-preview")).toBeNull();
      within(row).getByTestId("gpu-card-actual-marker");
    });
  });

  it("keeps a valid focus through refresh and clears an absent key before it returns", async () => {
    const initial = {
      ...allocation,
      endpoint: "sample-a",
      replica: "pod-old",
      instance: "pod-old",
      memoryMiB: 10 * 1024,
    };
    const refreshedSample = (replica: string, usedGiB: number) =>
      sample(
        "neutree_endpoint_replica_accelerator_memory_used_bytes",
        usedGiB * 1024 ** 3,
        { endpoint: "sample-a", replica },
      );
    const baseSamples = [
      sample("neutree_accelerator_memory_total_bytes", 32 * 1024 ** 3),
      sample("neutree_accelerator_memory_used_bytes", 21 * 1024 ** 3),
    ];
    const view = render(
      card({
        variant: "inventory",
        display: "cards",
        allocations: [initial],
        samples: [...baseSamples, refreshedSample("pod-old", 6)],
      }),
    );
    fireEvent.focus(
      screen.getByRole("button", { name: /^sample-a, 10\.0 GiB/ }),
    );
    expect(
      (await screen.findByTestId("endpoint-allocation-preview")).textContent,
    ).toContain("observations.actualOfReserved:60");

    view.rerender(
      card({
        variant: "inventory",
        display: "cards",
        allocations: [{ ...initial }],
        samples: [...baseSamples, refreshedSample("pod-old", 7)],
      }),
    );
    await waitFor(() => {
      expect(
        screen.getByTestId("endpoint-allocation-preview").textContent,
      ).toContain("observations.actualOfReserved:70");
    });

    view.rerender(
      card({
        variant: "inventory",
        display: "cards",
        allocations: [],
        samples: baseSamples,
      }),
    );
    screen.getByText("observations.endpointAllocationUnavailable");

    view.rerender(
      card({
        variant: "inventory",
        display: "cards",
        allocations: [
          {
            ...initial,
            replica: "pod-new",
            instance: "pod-new",
          },
        ],
        samples: [...baseSamples, refreshedSample("pod-new", 8)],
      }),
    );
    const row = screen.getByTestId("gpu-inventory-card");
    within(row).getByTestId("gpu-card-actual-marker");
    expect(
      within(row).queryByTestId("endpoint-segment-actual-marker"),
    ).toBeNull();
    expect(screen.queryByTestId("endpoint-allocation-preview")).toBeNull();
  });

  it("shows replica composition and keeps hardware details in the row action", () => {
    render(
      card({
        replica: allocation,
        samples: [
          sample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            12 * 1024 ** 3,
            { endpoint: "instance", replica: "pod" },
          ),
          sample(
            "neutree_endpoint_replica_accelerator_utilization_ratio",
            0.75,
            { endpoint: "instance", replica: "pod" },
          ),
          sample("neutree_node_accelerator_example_info", 1, {
            architecture: "extension-arch",
          }),
          sample("neutree_node_accelerator_hardware_info", 1, {
            architecture: "generic-arch",
          }),
          sample("neutree_node_accelerator_example_info", 1, {
            node: "other",
            architecture: "wrong-node",
          }),
        ],
      }),
    );

    const row = screen.getByTestId("gpu-allocation-row");
    expect(row.textContent).toContain("12.0");
    expect(row.textContent).toContain("15.0");
    expect(row.textContent).toContain("75%");
    expect(row.textContent).toContain("observations.modelWeights 2.0 GiB");
    expect(row.textContent).toContain("observations.l0KvCache 8.0 GiB");

    fireEvent.click(row);
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("gpu");
    expect(dialog.textContent).toContain("model");
    within(dialog).getAllByText("instance");
    expect(
      within(dialog).queryByRole("button", {
        name: /observations\.(expand|collapse)Allocation/,
      }),
    ).toBeNull();
    within(dialog).getByText("extension-arch");
    expect(within(dialog).queryByText("wrong-node")).toBeNull();
  });

  it("keeps replica usage unknown when no per-Endpoint sample exists", () => {
    render(card({ replica: allocation }));

    screen.getByText("observations.noMeasurement");
    const row = screen.getByTestId("gpu-allocation-row");
    expect(row.textContent).toContain(EMPTY_VALUE);
    // "Unused" is reserved minus actual, so with no measurement there is no
    // number to print — the line is omitted rather than shown as a dash.
    expect(row.textContent).not.toContain("observations.allocatedUnused");
  });

  it("keeps a tiny positive replica overage from rounding to zero", () => {
    render(
      card({
        replica: allocation,
        samples: [
          sample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            15 * 1024 ** 3 + 1024 ** 2,
            { endpoint: "instance", replica: "pod" },
          ),
        ],
      }),
    );

    const row = screen.getByTestId("gpu-allocation-row");
    expect(row.textContent).toContain(
      "observations.usedAndExceedsReserved:100,<0.1 GiB",
    );
  });

  it("keeps the physical-card allocation bar when one Endpoint owns the GPU", () => {
    const partialAllocation = {
      ...allocation,
      memoryMiB: 8 * 1024,
    };
    render(
      card({
        allocations: [partialAllocation],
        device: {
          ...device,
          allocatedMiB: 8 * 1024,
        },
        replica: partialAllocation,
      }),
    );

    fireEvent.click(screen.getByTestId("gpu-allocation-row"));
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("8.0 / 15.0 GiB");
    within(dialog).getByRole("group", {
      name: "observations.allocationByEndpoint",
    });
    within(dialog).getByRole("button", {
      name: /instance, 8\.0 GiB observations\.reservedLower/,
    });
    within(dialog).getByText("observations.endpointCount:1");
  });

  it("keeps a truncated product name reachable from the keyboard", async () => {
    vi.mocked(useIsTruncated).mockReturnValue(true);
    render(
      card({
        device: {
          ...device,
          product: "NVIDIA-H200-NVL-141GB-HBM3e-SXM6-Module-for-HGX",
        },
      }),
    );

    const product = screen.getByTestId("gpu-observation-product");
    expect(product.getAttribute("tabindex")).toBe("0");
    fireEvent.focus(product);

    expect((await screen.findByRole("tooltip")).textContent).toContain(
      "NVIDIA-H200-NVL-141GB-HBM3e-SXM6-Module-for-HGX",
    );
  });

  it("keeps the card segment categorical and explains it in the tooltip", async () => {
    render(
      card({
        variant: "inventory",
        display: "cards",
        samples: [
          sample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            12 * 1024 ** 3,
            { endpoint: "instance", replica: "pod" },
          ),
        ],
      }),
    );

    const row = screen.getByTestId("gpu-inventory-card");
    fireEvent.focus(
      screen.getByRole("button", {
        name: /^instance, 15\.0 GiB/,
      }),
    );

    const tooltip = await screen.findByTestId("endpoint-allocation-preview");
    expect(
      within(row).queryByTestId("endpoint-segment-weights-pattern"),
    ).toBeNull();
    within(tooltip).getByTestId("endpoint-allocation-usage");
    within(tooltip).getByTestId("endpoint-usage-scale");
    within(tooltip).getByTestId("endpoint-usage-actual-marker");
    // The name is a way into the object, not just a label.
    expect(
      within(tooltip)
        .getByRole("link", { name: "instance" })
        .getAttribute("href"),
    ).toBe("/default/endpoints/show/instance");
    expect(tooltip.textContent).toContain("instance");
    expect(tooltip.textContent).toContain("observations.modelWeights");
    expect(tooltip.textContent).toContain("2.0 GiB");
    expect(tooltip.textContent).toContain("observations.l0KvCacheCapacity");
    expect(tooltip.textContent).toContain("8.0 GiB");
    expect(tooltip.textContent).toContain("observations.otherReservation");
    expect(tooltip.textContent).toContain("5.0 GiB");
    expect(tooltip.textContent).toContain("observations.actualVramUsage");
    expect(tooltip.textContent).toContain("12.0 GiB");
    expect(tooltip.textContent).toMatch(/observations\.actualOfReserved:80/);
  });

  it("shows when actual usage exceeds the Endpoint reservation", async () => {
    render(
      card({
        variant: "inventory",
        samples: [
          sample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            15 * 1024 ** 3 + 1024 ** 2,
            { endpoint: "instance", replica: "pod" },
          ),
        ],
      }),
    );

    fireEvent.focus(
      screen.getByRole("button", {
        name: /^instance, 15\.0 GiB/,
      }),
    );

    const tooltip = await screen.findByTestId("endpoint-allocation-preview");
    expect(tooltip.textContent).toContain(
      "observations.usedAndExceedsReserved:100,<0.1 GiB",
    );
    within(tooltip).getByTestId("endpoint-usage-scale");
    within(tooltip).getByTestId("endpoint-usage-actual-marker");
    within(tooltip).getByTestId("actual-marker-legend");
  });

  it("omits composition rows that have no data from the tooltip", async () => {
    render(
      card({
        variant: "inventory",
        allocations: [
          {
            ...allocation,
            modelWeightsMiB: null,
            kvCacheCapacityMiB: null,
          },
        ],
        samples: [
          sample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            12 * 1024 ** 3,
            { endpoint: "instance", replica: "pod" },
          ),
        ],
      }),
    );

    fireEvent.focus(
      screen.getByRole("button", {
        name: /^instance, 15\.0 GiB/,
      }),
    );

    const tooltip = await screen.findByTestId("endpoint-allocation-preview");
    within(tooltip).getByText("observations.reservedVram");
    within(tooltip).getByText("observations.actualVramUsage");
    expect(within(tooltip).queryByText("observations.modelWeights")).toBeNull();
    expect(
      within(tooltip).queryByText("observations.l0KvCacheCapacity"),
    ).toBeNull();
    expect(
      within(tooltip).queryByText("observations.otherReservation"),
    ).toBeNull();
  });

  it("keeps the first eight Endpoints individual and exposes the rest from More", async () => {
    const many = Array.from({ length: 9 }, (_, index) => ({
      ...allocation,
      endpoint: `endpoint-${index + 1}`,
      replica: `pod-${index + 1}`,
      instance: `pod-${index + 1}`,
      memoryMiB: 1024,
      modelWeightsMiB: 512,
      kvCacheCapacityMiB: 256,
    }));
    render(
      card({
        variant: "inventory",
        device: {
          ...device,
          totalMiB: 10 * 1024,
          allocatedMiB: 9 * 1024,
        },
        allocations: many,
      }),
    );

    const bar = screen.getByRole("group", {
      name: "observations.allocationByEndpoint",
    });
    expect(within(bar).getAllByRole("button")).toHaveLength(9);
    for (const endpoint of ["endpoint-7", "endpoint-8"]) {
      within(bar).getByRole("button", {
        name: new RegExp(endpoint),
      });
    }

    // Past eight named Endpoints the bar carries the list's numbers and a
    // neutral More marker, so colour is never the only identifier.
    expect(bar.textContent).toContain("+1");
    for (const index of [1, 2, 3, 4, 5, 6, 7, 8]) {
      expect(bar.textContent).toContain(String(index));
    }

    const more = within(bar).getByRole("button", {
      name: /observations.moreAllocationsLabel/,
    });
    fireEvent.focus(more);

    const tooltip = await screen.findByTestId("gpu-more-preview");
    expect(tooltip.textContent).toContain("endpoint-9");
    expect(tooltip.textContent).toContain("1.0 GiB");
  });

  it("uses the whole card as the details trigger", () => {
    render(card({ variant: "inventory", display: "cards" }));

    const cardElement = screen.getByTestId("gpu-inventory-card");
    within(cardElement).getByRole("button", {
      name: "clusters.fields.gpuNumber 0 clusters.actions.copyUuid",
    });
    fireEvent.click(cardElement);

    expect(screen.getByRole("dialog").textContent).toContain("gpu");
  });

  it("shows an empty VRAM track when the card has no Endpoint allocation", () => {
    render(
      card({
        variant: "inventory",
        display: "cards",
        allocations: [],
        device: {
          ...device,
          allocatedMiB: 0,
        },
      }),
    );

    const cardElement = screen.getByTestId("gpu-inventory-card");
    within(cardElement).getByText("observations.vramAllocation");
    within(cardElement).getByRole("img", {
      name: "observations.noEndpointAllocation",
    });
    expect(
      within(cardElement).queryByText("observations.actualMemory"),
    ).toBeNull();
    within(cardElement).getByText("observations.deviceUtilization");
    expect(
      within(cardElement).queryByText("observations.endpoints"),
    ).toBeNull();
    expect(within(cardElement).queryByText("clusters.options.free")).toBeNull();
  });

  it("does not mark zero actual usage on an unallocated inventory row", () => {
    render(
      card({
        variant: "inventory",
        allocations: [],
        device: {
          ...device,
          allocatedMiB: 0,
        },
        samples: [
          sample("neutree_accelerator_memory_total_bytes", 16 * 1024 ** 3),
          sample("neutree_accelerator_memory_used_bytes", 0),
        ],
      }),
    );

    const row = screen.getByTestId("gpu-inventory-row");
    within(row).getByRole("img", {
      name: "observations.noEndpointAllocation",
    });
    expect(within(row).queryByTestId("gpu-card-actual-marker")).toBeNull();
    expect(within(row).queryByTestId("gpu-actual-usage-marker")).toBeNull();
    expect(
      within(row).getByTestId("gpu-actual-usage-legend").textContent,
    ).toContain("0.0 GiB");
  });

  it("does not invent a physical scale when physical VRAM is unknown", () => {
    render(
      card({
        variant: "inventory",
        display: "cards",
        device: {
          ...device,
          totalMiB: null,
        },
      }),
    );

    const cardElement = screen.getByTestId("gpu-inventory-card");
    within(cardElement).getByText("observations.physicalVramUnavailable");
    expect(cardElement.textContent).toContain(
      `observations.allocated 15.0 / ${EMPTY_VALUE} GiB`,
    );
  });

  it("shows VRAM allocation, usage, compute and GPU utilization", () => {
    render(
      card({
        variant: "inventory",
        display: "cards",
        device: { ...device, coreUnits: 100, availableCoreUnits: 40 },
        samples: [
          sample("neutree_accelerator_memory_total_bytes", 16 * 1024 ** 3),
          sample("neutree_accelerator_memory_used_bytes", 8 * 1024 ** 3),
          sample("neutree_accelerator_utilization_ratio", 0.5),
        ],
      }),
    );

    const cardElement = screen.getByTestId("gpu-inventory-card");
    within(cardElement).getByText("observations.vramAllocation");
    expect(cardElement.textContent).toContain("15.0 / 16.0 GiB");
    within(cardElement).getByText("50%");
    expect(
      within(cardElement).getByTestId("gpu-actual-usage-legend").textContent,
    ).toContain("8.0 GiB");
    expect(cardElement.textContent).toContain("60 / 100");
    within(cardElement).getByRole("progressbar", {
      name: "observations.computeAllocation",
    });
    within(cardElement).getByRole("progressbar", {
      name: "observations.deviceUtilization",
    });
  });

  it("keeps allocation visible when the GPU is unhealthy", () => {
    render(
      card({
        variant: "inventory",
        display: "cards",
        device: {
          ...device,
          healthy: false,
        },
      }),
    );

    const cardElement = screen.getByTestId("gpu-inventory-card");
    within(cardElement).getByText("clusters.options.unhealthy");
    within(cardElement).getByRole("button", { name: /^instance,/ });
    within(cardElement).getByText("observations.vramAllocation");
  });

  it("keeps usage unknown without hiding allocation", () => {
    render(
      card({
        variant: "inventory",
        display: "cards",
        samples: [],
      }),
    );

    const cardElement = screen.getByTestId("gpu-inventory-card");
    within(cardElement).getByText("observations.vramAllocation");
    expect(cardElement.textContent).toContain("15.0 / 15.0 GiB");
    expect(
      within(cardElement).queryByTestId("gpu-card-actual-marker"),
    ).toBeNull();
    within(cardElement).getByRole("button", { name: /^instance,/ });
  });

  it("shows allocation unknown without fabricating owner segments", () => {
    render(
      card({
        variant: "inventory",
        display: "cards",
        device: {
          ...device,
          allocatedMiB: null,
        },
      }),
    );

    const cardElement = screen.getByTestId("gpu-inventory-card");
    within(cardElement).getByRole("img", {
      name: "observations.allocationUnknown",
    });
    within(cardElement).getByText("observations.allocationUnknown");
    expect(
      within(cardElement).queryByRole("button", { name: /^instance,/ }),
    ).toBeNull();
  });

  const openDetails = () =>
    fireEvent.click(
      screen.getByRole("button", { name: "observations.detailsForGpu:0" }),
    );

  it("shows an over-reservation usage bar without an empty composition legend", () => {
    const usageOnly = {
      ...allocation,
      memoryMiB: 24 * 1024,
      modelWeightsMiB: null,
      kvCacheCapacityMiB: null,
    };
    render(
      card({
        allocations: [usageOnly],
        device: {
          ...device,
          totalMiB: 48 * 1024,
          allocatedMiB: 24 * 1024,
        },
        samples: [
          sample("neutree_accelerator_memory_total_bytes", 48 * 1024 ** 3),
          sample("neutree_accelerator_memory_used_bytes", 0),
          sample("neutree_accelerator_utilization_ratio", 0),
          sample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            24 * 1024 ** 3 + 1024 ** 2,
            { endpoint: "instance", replica: "pod" },
          ),
        ],
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");
    const usage = within(dialog).getByTestId("endpoint-allocation-usage");
    expect(usage.textContent).toContain("observations.reservedVram");
    expect(usage.textContent).toContain("24.0 GiB");
    expect(usage.textContent).toContain(
      "observations.usedAndExceedsReserved:100,<0.1 GiB",
    );
    expect(dialog.textContent).not.toContain("observations.usedShare");
    expect(
      within(dialog).getByTestId("vram-allocation-reading").textContent,
    ).toContain("24.0 / 48.0 GiB");
    expect(
      within(dialog).getByTestId("gpu-actual-usage-legend").textContent,
    ).toContain("24.0 GiB");
    expect(dialog.textContent).not.toContain("observations.modelWeights");
    expect(dialog.textContent).not.toContain("observations.l0KvCache");
    expect(dialog.textContent).not.toContain("observations.otherReservation");
    within(usage).getByTestId("endpoint-usage-scale");
    within(usage).getByTestId("endpoint-usage-actual-marker");
    within(usage).getByTestId("actual-marker-legend");
  });

  it("marks actual usage on the Endpoint row in GPU details when it fits the reservation", () => {
    render(
      card({
        samples: [
          sample("neutree_accelerator_memory_total_bytes", 15 * 1024 ** 3),
          sample("neutree_accelerator_memory_used_bytes", 12 * 1024 ** 3),
          sample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            12 * 1024 ** 3,
            { endpoint: "instance", replica: "pod" },
          ),
        ],
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");
    const usage = within(dialog).getByTestId("endpoint-allocation-usage");
    within(usage).getByTestId("endpoint-usage-scale");
    within(usage).getByTestId("endpoint-usage-actual-marker");
    expect(usage.textContent).toContain("observations.actualOfReserved:80");
  });

  it("labels the live VRAM summary as actual usage rather than allocation", () => {
    const partialAllocation = {
      ...allocation,
      memoryMiB: 8 * 1024,
    };
    render(
      card({
        allocations: [partialAllocation],
        device: {
          ...device,
          allocatedMiB: 8 * 1024,
        },
        samples: [
          sample("neutree_accelerator_memory_total_bytes", 15 * 1024 ** 3),
          sample("neutree_accelerator_memory_used_bytes", 10 * 1024 ** 3),
          sample("neutree_accelerator_utilization_ratio", 0.5),
        ],
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");
    const actualUsage = within(dialog).getByTestId("vram-actual-usage-reading");
    within(actualUsage).getByText("observations.actualVramUsage");
    expect(actualUsage.textContent).toContain("10.0 / 15.0 GiB");
    expect(actualUsage.textContent).not.toContain("observations.allocated");
    expect(
      within(dialog).getByTestId("vram-allocation-reading").textContent,
    ).toContain("8.0 / 15.0 GiB");
  });

  it("reports allocation that exceeds physical VRAM", () => {
    render(
      card({
        device: {
          ...device,
          totalMiB: 10 * 1024,
        },
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");
    within(dialog).getByText(
      "observations.allocationExceedsPhysicalBy:5.0 GiB",
    );
  });

  it("uses shared empty values across a non-finite allocation breakdown", () => {
    const invalidAllocations = Array.from({ length: 9 }, (_, index) => ({
      ...allocation,
      endpoint: `endpoint-${index}`,
      instance: `pod-${index}`,
      replica: `pod-${index}`,
      memoryMiB: Number.NaN,
      modelWeightsMiB: null,
      kvCacheCapacityMiB: null,
    }));
    render(
      card({
        variant: "inventory",
        device: { ...device, allocatedMiB: Number.NaN },
        allocations: invalidAllocations,
      }),
    );

    const allocationBar = screen.getByRole("group", {
      name: "observations.allocationByEndpoint",
    });
    expect(
      within(allocationBar).getAllByRole("button", {
        name: /observations\.allocationUnknown/,
      }).length,
    ).toBeGreaterThan(0);
    expect(
      within(allocationBar)
        .getByRole("button", {
          name: /observations\.moreAllocationsLabel/,
        })
        .getAttribute("aria-label"),
    ).toContain("observations.allocationUnknown");

    openDetails();

    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain(
      "observations.reservedTotal:observations.allocationUnknown",
    );
    expect(dialog.textContent).toContain(
      "observations.reservedAmount:observations.allocationUnknown",
    );
  });

  it("marks stale observations without discarding allocation", () => {
    const staleSample = sample("neutree_accelerator_utilization_ratio", 0.5);
    staleSample.observed_at = Math.floor(Date.now() / 1000) - 3 * 60 * 60;
    render(card({ samples: [staleSample] }));

    openDetails();
    const dialog = screen.getByRole("dialog");
    within(dialog).getByText("observations.staleSample");
    within(dialog).getByTestId("vram-allocation-reading");
  });

  it("keeps allocation when runtime observations are unavailable", () => {
    render(
      card({
        observationStatus: "unavailable",
        samples: [],
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");
    within(dialog).getByText("observations.status.unavailable");
    within(dialog).getAllByText("observations.vramAllocation");
  });

  it("shows an idle card as real zeros, not as a missing measurement", () => {
    render(
      card({
        allocations: [],
        device: { ...device, allocatedMiB: 0 },
        samples: [
          sample("neutree_accelerator_utilization_ratio", 0),
          sample("neutree_accelerator_memory_total_bytes", 15360 * 1024 ** 2),
          sample("neutree_accelerator_memory_used_bytes", 0),
        ],
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");

    expect(
      within(dialog).getByTestId("vram-allocation-reading").textContent,
    ).toContain("0.0 / 15.0 GiB");
    expect(
      within(dialog).getByTestId("gpu-actual-usage-legend").textContent,
    ).toContain("0.0 GiB");
    expect(dialog.textContent).toContain("0.0");
    expect(dialog.textContent).toContain("15.0 GiB");
    expect(dialog.textContent).toContain("0%");
    expect(dialog.textContent).not.toContain("observations.status.no_data");
  });

  it("shows compute, utilization, temperature and power in GPU details", () => {
    render(
      card({
        device: { ...device, coreUnits: 100, availableCoreUnits: 40 },
        samples: [
          sample("neutree_accelerator_utilization_ratio", 0.75),
          sample("neutree_accelerator_temperature_celsius", 54),
          sample("neutree_accelerator_power_usage_watts", 63),
        ],
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("60 / 100");
    within(dialog).getByText("75%");
    within(dialog).getByText("54 °C");
    within(dialog).getByText("63 W");
    within(dialog).getByRole("progressbar", {
      name: "observations.computeAllocation",
    });
  });

  it("keeps the nine hardware fields stable and leaves missing ones empty", () => {
    render(
      card({
        samples: [
          sample("neutree_node_accelerator_hardware_info", 1, {
            architecture: "Hopper",
            pcie_generation: "5",
          }),
        ],
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");

    within(dialog).getByText("Hopper");
    within(dialog).getByText("Gen 5");
    // An unreported field keeps its slot: the grid must not reflow per device.
    within(dialog).getByText("observations.hardwareFields.numa_node");
    // No reported counter: the fixed grid shows the gaps itself.
    expect(dialog.textContent).not.toContain("observations.hardwareReported");
    expect(within(dialog).getAllByText(EMPTY_VALUE).length).toBeGreaterThan(0);
    // Endpoint and replica counts appear once in the VRAM summary, not duplicated in a footer.
    expect(
      within(dialog).getAllByText(/observations\.endpointCount/),
    ).toHaveLength(1);
    expect(
      within(dialog).getAllByText(/observations\.replicaAllocations/),
    ).toHaveLength(1);
  });

  it("hides NVIDIA-only interconnect fields on non-NVIDIA accelerators", () => {
    render(
      card({
        device: { ...device, product: "AMD_MI300X" },
        samples: [
          sample("neutree_node_accelerator_hardware_info", 1, {
            pcie_generation: "5",
          }),
        ],
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");

    within(dialog).getByText("Gen 5");
    expect(
      within(dialog).queryByText("observations.hardwareFields.nvlink"),
    ).toBeNull();
    expect(
      within(dialog).queryByText("observations.hardwareFields.nvswitch"),
    ).toBeNull();
  });

  it("derives the FP16 estimate from utilisation and labels it as an estimate", () => {
    render(
      card({
        device: { ...device, peakFP16TFLOPS: 100 },
        samples: [sample("neutree_accelerator_utilization_ratio", 0.5)],
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");

    within(dialog).getByText("observations.fp16Estimate");
    // 50% of a 100 TFLOPS peak.
    expect(dialog.textContent).toContain("50.0");
    expect(dialog.textContent).toContain("100.0");
    expect(dialog.textContent).toContain("observations.tflopsPeak");
  });

  it("keeps only the device tick on the card bar in GPU details", () => {
    render(
      card({
        samples: [
          sample("neutree_accelerator_memory_total_bytes", 15 * 1024 ** 3),
          sample("neutree_accelerator_memory_used_bytes", 12 * 1024 ** 3),
          sample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            5 * 1024 ** 3,
            { endpoint: "instance", replica: "pod" },
          ),
        ],
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");
    fireEvent.focus(
      within(dialog).getByRole("button", { name: /^instance, 15\.0 GiB/ }),
    );

    within(dialog).getByTestId("gpu-card-actual-marker");
    const allocationBar = within(dialog).getByRole("group", {
      name: "observations.allocationByEndpoint",
    });
    expect(
      within(allocationBar).queryByTestId("endpoint-segment-weights-pattern"),
    ).toBeNull();
    expect(
      within(allocationBar).queryByTestId("endpoint-segment-actual-marker"),
    ).toBeNull();
  });

  it("expands the matching card when a bar segment is clicked", () => {
    const other = {
      ...allocation,
      endpoint: "instance-2",
      model: "model-2",
      replica: "pod-2",
      instance: "pod-2",
    };
    render(
      card({
        allocations: [allocation, other],
        samples: [
          sample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            10 * 1024 ** 3,
            { endpoint: "instance", replica: "pod" },
          ),
        ],
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).queryAllByRole("button", { expanded: true }).length,
    ).toBe(0);

    // The bar is a control inside the sheet: no hover layer, a click selects.
    fireEvent.click(
      within(dialog).getByRole("button", { name: /^instance, 15\.0 GiB/ }),
    );
    expect(
      within(dialog).queryAllByRole("button", { expanded: true }).length,
    ).toBe(1);
    within(dialog).getByRole("link", {
      name: "observations.openEndpoint:instance",
    });
  });

  it("keeps the row name plain and offers one deliberate way out", () => {
    render(card({}));

    openDetails();
    const dialog = screen.getByRole("dialog");
    const openLink = within(dialog).getByRole("link", {
      name: "observations.openEndpoint:instance",
    });

    expect(openLink.getAttribute("href")).toBe(
      "/default/endpoints/show/instance",
    );
    // The name itself must not be a link: the row also expands on click.
    expect(within(dialog).queryByRole("link", { name: "instance" })).toBeNull();
  });

  it("keeps one Endpoint allocation expanded at a time", () => {
    const other = {
      ...allocation,
      endpoint: "instance-2",
      model: "model-2",
      replica: "pod-2",
      instance: "pod-2",
    };
    render(card({ allocations: [allocation, other] }));

    openDetails();
    const dialog = screen.getByRole("dialog");
    const expandedCount = () =>
      within(dialog).queryAllByRole("button", { expanded: true }).length;

    // Several Endpoints start collapsed; there is nothing to disambiguate for one.
    expect(expandedCount()).toBe(0);

    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "observations.expandAllocation:instance",
      }),
    );
    expect(expandedCount()).toBe(1);
    // The expanded card carries its own legend instead of a duplicated bar.
    expect(dialog.textContent).toContain("observations.modelWeights");
    expect(dialog.textContent).toContain("2.0 GiB");

    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "observations.expandAllocation:instance-2",
      }),
    );
    expect(expandedCount()).toBe(1);
  });

  it("keeps per-replica details even when values match", () => {
    const replicas = Array.from({ length: 3 }, (_, index) => ({
      ...allocation,
      replica: `pod-${index + 1}`,
      instance: `pod-${index + 1}`,
      memoryMiB: Math.round(7.8 * 1024),
    }));
    render(
      card({
        allocations: replicas,
        samples: replicas.map((replica) =>
          sample(
            "neutree_endpoint_replica_accelerator_memory_used_bytes",
            6.8 * 1024 ** 3,
            { endpoint: replica.endpoint, replica: replica.replica },
          ),
        ),
      }),
    );

    openDetails();
    const dialog = screen.getByRole("dialog");

    within(dialog).getByText("observations.replicaLabel");
    within(dialog).getByText("observations.actual");
    within(dialog).getByText("observations.requestedCapacity");
    expect(within(dialog).queryByText("observations.usedColumn")).toBeNull();
    expect(dialog.textContent).not.toContain("uniformReplicaUsage");
  });
});
