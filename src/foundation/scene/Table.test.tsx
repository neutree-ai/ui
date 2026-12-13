import type { Column } from "@tanstack/react-table";
import { describe, expect, it, vi } from "vitest";
import {
  getColumnViewOptionsLabel,
  hasUserFilters,
  mapTableColumn,
} from "./Table";

vi.mock("@refinedev/react-table", () => ({
  useTable: vi.fn(),
}));

const makeColumn = ({
  id,
  header,
  viewOptionsLabel,
}: {
  id: string;
  header?: unknown;
  viewOptionsLabel?: string;
}) =>
  ({
    id,
    columnDef: {
      header,
      meta: viewOptionsLabel ? { viewOptionsLabel } : undefined,
    },
  }) as Column<unknown>;

describe("getColumnViewOptionsLabel", () => {
  it("uses explicit view options label for function headers", () => {
    const label = getColumnViewOptionsLabel(
      makeColumn({
        id: "accelerator_virtualization",
        header: () => null,
        viewOptionsLabel: "Accelerator Virtualization",
      }),
      (key) => key,
    );

    expect(label).toBe("Accelerator Virtualization");
  });

  it("uses string header labels directly", () => {
    const label = getColumnViewOptionsLabel(
      makeColumn({
        id: "status",
        header: "Status",
      }),
      (key) => key,
    );

    expect(label).toBe("Status");
  });

  it("uses translated column IDs when a non-string header has no explicit label", () => {
    const label = getColumnViewOptionsLabel(
      makeColumn({
        id: "accelerator_virtualization",
        header: () => null,
      }),
      (key) =>
        key === "accelerator_virtualization"
          ? "Accelerator Virtualization"
          : key,
    );

    expect(label).toBe("Accelerator Virtualization");
  });

  it("humanizes column IDs when no translation exists", () => {
    const label = getColumnViewOptionsLabel(
      makeColumn({
        id: "metadata->creation_timestamp",
        header: () => null,
      }),
      (key) => key,
    );

    expect(label).toBe("metadata creation timestamp");
  });
});

describe("Table", () => {
  it("passes column view options labels into column metadata", () => {
    const acceleratorColumn = mapTableColumn({
      id: "accelerator_virtualization",
      accessorKey: "spec.accelerator_virtualization",
      header: () => null,
      viewOptionsLabel: "Accelerator Virtualization",
    });
    const statusColumn = mapTableColumn({
      id: "status",
      accessorKey: "status",
      header: "Status",
    });

    expect(acceleratorColumn?.meta).toEqual({
      viewOptionsLabel: "Accelerator Virtualization",
    });
    expect(statusColumn?.meta).toBeUndefined();
  });
});

describe("hasUserFilters", () => {
  const state = { field: "state", operator: "eq", value: "firing" } as const;
  const search = { field: "name", operator: "contains", value: "x" } as const;

  it.each([
    { filters: [], permanent: [], expected: false },
    { filters: [state], permanent: [state], expected: false },
    { filters: [state, search], permanent: [state], expected: true },
    { filters: [search], permanent: undefined, expected: true },
  ])(
    "$filters.length filters, $permanent.length permanent -> $expected",
    ({ filters, permanent, expected }) => {
      expect(hasUserFilters([...filters], permanent && [...permanent])).toBe(
        expected,
      );
    },
  );
});
