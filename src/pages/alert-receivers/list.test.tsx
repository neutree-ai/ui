import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasGlobalPermission: vi.fn(),
}));

vi.mock("@/foundation/scene/ListPage", () => ({
  ListPage: ({
    canCreate,
    children,
  }: {
    canCreate?: boolean;
    children: ReactNode;
  }) => (
    <>
      {canCreate && <button type="button">add</button>}
      {children}
    </>
  ),
}));

vi.mock("@/foundation/scene/Table", () => {
  const Table = () => null;
  Table.Column = () => null;
  return { Table, defaultSorters: {} };
});

vi.mock("@/foundation/scene/metadata-columns", () => ({
  useMetadataColumns: () => ({}),
}));

vi.mock("@/foundation/scene/ResourceTabs", () => ({
  ResourceTabs: () => <nav data-testid="resource-tabs" />,
}));

import { useHasGlobalPermission } from "@/foundation/hooks/use-has-permission";
import { AlertReceiversList } from "./list";

it.each([true, false])(
  "offers the other alert pages, and Add only with the grant: %s",
  (allowed) => {
    vi.mocked(useHasGlobalPermission).mockReturnValue({
      allowed,
      isLoading: false,
    });
    render(<AlertReceiversList />);
    screen.getByTestId("resource-tabs");
    expect(screen.queryAllByRole("button")).toHaveLength(allowed ? 1 : 0);
  },
);
