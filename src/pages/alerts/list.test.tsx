import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const tableProps = vi.hoisted(() => ({
  current: undefined as
    | { refineCoreProps: { filters: { permanent: unknown[] } } }
    | undefined,
}));

vi.mock("@/foundation/scene/Table", () => {
  const Table = (props: { filters: ReactNode }) => {
    tableProps.current = props as never;
    return <div>{props.filters}</div>;
  };
  Table.Column = () => null;
  return { Table };
});

const useListMock = vi.hoisted(() => vi.fn());

vi.mock("@refinedev/core", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useList: useListMock,
}));

vi.mock("@/domains/alert/components/AlertDetailDrawer", () => ({
  AlertDetailDrawer: ({
    alert,
    onClose,
  }: {
    alert: { id: number } | null;
    onClose: () => void;
  }) =>
    alert ? (
      <button type="button" data-testid="drawer" onClick={onClose}>
        {alert.id}
      </button>
    ) : null,
}));

vi.mock("@/foundation/scene/ListPage", () => ({
  ListPage: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/foundation/hooks/use-workspace", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useWorkspace: () => ({ current: "team-a" }),
}));

import { AlertsList } from "./list";

const Search = () => <span data-testid="search">{useLocation().search}</span>;

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <AlertsList />
      <Search />
    </MemoryRouter>,
  );

const permanent = () => tableProps.current?.refineCoreProps.filters.permanent;

describe("AlertsList filters", () => {
  beforeEach(() => {
    useListMock.mockReset();
    useListMock.mockReturnValue({ data: undefined });
  });

  it("opens on the active alerts of the workspace and the global ones", () => {
    renderAt("/team-a/alerts");
    expect(permanent()).toEqual([
      { field: "state", operator: "in", value: ["firing", "stale"] },
      expect.objectContaining({ operator: "or", key: "workspace" }),
    ]);
  });

  it("narrows to one endpoint from the URL and lists every state on demand", () => {
    renderAt("/team-a/alerts?endpoint=chat");
    fireEvent.click(screen.getByRole("button", { name: "alerts.filters.all" }));

    expect(permanent()).toEqual([
      expect.objectContaining({ key: "workspace" }),
      { field: "labels->>endpoint", operator: "eq", value: "chat" },
    ]);
  });
});

describe("AlertsList deep link", () => {
  beforeEach(() => {
    useListMock.mockReset();
    useListMock.mockImplementation(
      ({ filters }: { filters: { value: unknown }[] }) => ({
        data:
          filters[0]?.value === 42
            ? { data: [{ id: 42, state: "resolved" }], total: 1 }
            : undefined,
      }),
    );
  });

  it("opens the alert of ?alert= whatever the filters, and closing clears it", () => {
    renderAt("/team-a/alerts?state=active&alert=42");

    expect(useListMock).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: "alerts",
        filters: [{ field: "id", operator: "eq", value: 42 }],
        queryOptions: expect.objectContaining({ enabled: true }),
      }),
    );
    fireEvent.click(screen.getByTestId("drawer"));

    expect(screen.queryByTestId("drawer")).toBeNull();
    expect(screen.getByTestId("search").textContent).toBe("?state=active");
  });

  it("opens nothing for an id that is not found", () => {
    renderAt("/team-a/alerts?alert=7");
    expect(screen.queryByTestId("drawer")).toBeNull();
  });
});
