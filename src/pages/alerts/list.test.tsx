import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const tableProps = vi.hoisted(() => ({
  current: undefined as
    | {
        loading: boolean;
        errorText: string;
        refineCoreProps: { filters: { permanent: unknown[] } };
      }
    | undefined,
}));

const serverText = vi.hoisted(() => ({ isWaiting: false }));
vi.mock("@/foundation/server-locale/use-server-locales", () => ({
  useServerLocales: () => serverText,
}));

vi.mock("@/foundation/scene/Table", () => {
  const Table = (props: { filters: ReactNode }) => {
    tableProps.current = props as never;
    return <div>{props.filters}</div>;
  };
  Table.Column = () => null;
  return { Table };
});

const useOne = vi.hoisted(() => vi.fn());

vi.mock("@refinedev/core", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useOne,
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

vi.mock("@/foundation/scene/ResourceTabs", () => ({
  ResourceTabs: () => <nav data-testid="resource-tabs" />,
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

beforeEach(() => {
  serverText.isWaiting = false;
  useOne.mockReset();
  useOne.mockImplementation(({ id }: { id?: number }) => ({
    data: id === 42 ? { data: { id: 42, state: "resolved" } } : undefined,
  }));
});

describe("AlertsList", () => {
  it("offers the other alert pages", () => {
    renderAt("/team-a/alerts");
    screen.getByTestId("resource-tabs");
  });

  it("keeps the state choice in the URL and passes it to the table", () => {
    renderAt("/team-a/alerts?endpoint=chat");
    const before = permanent();

    fireEvent.click(screen.getByRole("button", { name: "alerts.filters.all" }));

    expect(screen.getByTestId("search").textContent).toBe(
      "?endpoint=chat&state=all",
    );
    expect(permanent()).not.toEqual(before);
  });

  it.each([true, false])(
    "the table waits for the server text: %s",
    (waiting) => {
      serverText.isWaiting = waiting;
      renderAt("/team-a/alerts");
      expect(tableProps.current?.loading).toBe(waiting);
    },
  );

  it("tells a failed load apart from an empty list", () => {
    renderAt("/team-a/alerts");
    expect(tableProps.current?.errorText).toBe("alerts.loadFailed");
  });

  it("opens the alert of ?alert= and closing the drawer clears it", () => {
    renderAt("/team-a/alerts?state=active&alert=42");

    fireEvent.click(screen.getByTestId("drawer"));

    expect(screen.queryByTestId("drawer")).toBeNull();
    expect(screen.getByTestId("search").textContent).toBe("?state=active");
  });
});
