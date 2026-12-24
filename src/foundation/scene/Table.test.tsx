import {
  type CrudFilter,
  type DataProvider,
  type GetListParams,
  Refine,
} from "@refinedev/core";
import { QueryClient } from "@tanstack/react-query";
import type { Column } from "@tanstack/react-table";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getColumnViewOptionsLabel, mapTableColumn, Table } from "./Table";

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

type Item = { id: number; name: string };

const getList = vi.fn<(params: GetListParams) => Promise<unknown>>();
const dataProvider = {
  getList,
  getApiUrl: () => "",
} as unknown as DataProvider;
const items = (count: number, total = count) => ({
  data: Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `n${i + 1}`,
  })),
  total,
});
const lastQuery = () => getList.mock.lastCall?.[0];

const stateA: CrudFilter = { field: "state", operator: "eq", value: "a" };
const stateB: CrudFilter = { field: "state", operator: "eq", value: "b" };
const nameX: CrudFilter = { field: "name", operator: "contains", value: "x" };

const renderTable = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const ui = (permanent: CrudFilter[], prefix = "", waiting = false) => (
    <Refine
      dataProvider={dataProvider}
      resources={[{ name: "items" }]}
      options={{
        disableTelemetry: true,
        reactQuery: { clientConfig: queryClient },
      }}
    >
      <TooltipProvider>
        <Table
          searchField="name"
          rowTestId="item-row"
          rowKey={(item) => `item-${(item as Item).id}`}
          loading={waiting}
          emptyText="nothing here"
          errorText="could not load"
          refineCoreProps={{
            resource: "items",
            filters: { permanent },
            queryOptions: {},
          }}
        >
          <Table.Column id="id" accessorKey="id" header="ID" />
          <Table.Column
            id="name"
            accessorKey="name"
            header="Name"
            cell={({ row }) => `${prefix}${(row.original as Item).name}`}
          />
        </Table>
      </TooltipProvider>
    </Refine>
  );
  const view = render(ui([stateA]));
  return {
    rerender: (permanent: CrudFilter[], prefix?: string, waiting?: boolean) =>
      view.rerender(ui(permanent, prefix, waiting)),
  };
};

const search = (text: string) =>
  fireEvent.change(screen.getByTestId("table-search"), {
    target: { value: text },
  });

describe("Table filters", () => {
  beforeEach(() => {
    getList.mockReset();
    getList.mockResolvedValue(items(1));
  });

  it("keeps the search through a re-render and a change of permanent filters", async () => {
    const { rerender } = renderTable();
    search("x");
    await waitFor(() => expect(lastQuery()?.filters).toEqual([stateA, nameX]));

    rerender([stateA], "new:");
    await screen.findByText("new:n1");
    expect(lastQuery()?.filters).toEqual([stateA, nameX]);

    rerender([stateB]);
    await waitFor(() => expect(lastQuery()?.filters).toEqual([stateB, nameX]));

    // A permanent filter the page drops stops narrowing the list.
    rerender([]);
    await waitFor(() => expect(lastQuery()?.filters).toEqual([nameX]));
  });

  it("does not restore a dropped permanent filter with a search typed before the drop", async () => {
    const { rerender } = renderTable();
    await screen.findByText("n1");

    search("x");
    rerender([]);

    await waitFor(() => expect(lastQuery()?.filters).toEqual([nameX]));
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(lastQuery()?.filters).toEqual([nameX]);
  });

  it.each([
    {
      change: "permanent filter",
      apply: (rerender: (p: CrudFilter[]) => void) => rerender([stateB]),
    },
    { change: "search", apply: () => search("x") },
  ])("returns to the first page on a new $change", async ({ apply }) => {
    getList.mockResolvedValue(items(10, 30));
    const { rerender } = renderTable();
    await screen.findAllByTestId("item-row");
    fireEvent.click(
      screen.getByRole("button", { name: "table.pagination.goToNextPage" }),
    );
    await waitFor(() => expect(lastQuery()?.pagination?.current).toBe(2));

    apply(rerender);

    await waitFor(() => expect(lastQuery()?.pagination?.current).toBe(1));
  });

  it("keeps the current rows while the rows of a new filter load", async () => {
    const { rerender } = renderTable();
    await screen.findByText("n1");
    getList.mockReturnValue(new Promise(() => {}));

    rerender([stateB]);
    await waitFor(() => expect(lastQuery()?.filters).toEqual([stateB]));

    screen.getByText("n1");
    expect(screen.queryByTestId("table-loading")).toBeNull();
  });

  it("keeps the loading row while the page waits for more than the list", async () => {
    const { rerender } = renderTable();
    await screen.findByText("n1");

    rerender([stateA], "", true);
    screen.getByTestId("table-loading");
    expect(screen.queryByText("n1")).toBeNull();

    rerender([stateA], "", false);
    screen.getByText("n1");
  });

  it("says the list failed to load instead of the empty text", async () => {
    getList.mockRejectedValue(new Error("down"));
    renderTable();

    await screen.findByText("could not load");
    expect(screen.queryByText("nothing here")).toBeNull();
  });

  it("marks each row with the row test id and its key", async () => {
    getList.mockResolvedValue(items(2));
    renderTable();

    const rows = await screen.findAllByTestId("item-row");
    expect(rows.map((row) => row.getAttribute("data-row-key"))).toEqual([
      "item-1",
      "item-2",
    ]);
  });
});
