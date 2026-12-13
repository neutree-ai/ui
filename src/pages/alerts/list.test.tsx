import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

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

vi.mock("@/foundation/scene/ListPage", () => ({
  ListPage: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/foundation/hooks/use-workspace", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useWorkspace: () => ({ current: "team-a" }),
}));

import { AlertsList } from "./list";

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <AlertsList />
    </MemoryRouter>,
  );

const permanent = () => tableProps.current?.refineCoreProps.filters.permanent;

describe("AlertsList filters", () => {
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
