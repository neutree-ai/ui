import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { IdentitySource } from "@/domains/identity-source/types";

const state = vi.hoisted(() => ({ row: null as IdentitySource | null }));

vi.mock("@/foundation/scene/ListPage", () => ({
  ListPage: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

vi.mock("@/foundation/scene/metadata-columns", () => ({
  useMetadataColumns: () => ({
    name: null,
    creation_timestamp: null,
    action: null,
  }),
}));

vi.mock("@/foundation/scene/Table", () => {
  const Table = ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  );
  Table.Column = ({
    id,
    cell,
  }: {
    id?: string;
    cell?: (context: { row: { original: IdentitySource } }) => ReactNode;
  }) =>
    id === "type" ? (
      <div data-testid="type-cell">
        {cell?.({ row: { original: state.row! } })}
      </div>
    ) : null;
  return { Table, defaultSorters: { initial: [] } };
});

vi.mock("@/domains/identity-source/components/IdentitySourceStatus", () => ({
  IdentitySourceStatus: () => null,
}));
vi.mock(
  "@/domains/identity-source/components/IdentitySourceEnabledSwitch",
  () => ({
    IdentitySourceEnabledSwitch: () => null,
  }),
);
vi.mock(
  "@/domains/identity-source/components/IdentitySourceSyncResult",
  () => ({
    IdentitySourceLastSync: () => null,
  }),
);

import { IdentitySourcesList } from "./list";

describe("IdentitySourcesList", () => {
  it("renders the shared empty value when an identity source has no type", () => {
    state.row = {
      metadata: { name: "source-a" },
      spec: { enabled: false },
    } as IdentitySource;

    render(<IdentitySourcesList />);

    within(screen.getByTestId("type-cell")).getByTestId("empty-value");
  });

  it("keeps the translated type for a typed identity source", () => {
    state.row = {
      metadata: { name: "source-a" },
      spec: { enabled: true, type: "ldap" },
    } as IdentitySource;

    render(<IdentitySourcesList />);

    screen.getByText("identity_sources.types.ldap");
    expect(screen.queryByTestId("empty-value")).toBeNull();
  });
});
