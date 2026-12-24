import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const custom = vi.fn();

vi.mock("@refinedev/core", () => ({
  useGetIdentity: vi.fn(),
  useDataProvider: () => () => ({ custom }),
}));
vi.mock("./use-workspace", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useWorkspace: vi.fn(),
  useWorkspaceOptions: vi.fn(),
}));

import { useGetIdentity } from "@refinedev/core";
import { useHasWorkspacedPermission } from "./use-has-permission";
import { useWorkspace, useWorkspaceOptions } from "./use-workspace";

const LISTED = ["a", "b", "c", "d", "e", "f", "g", "h"];

/** `grants`: the workspaces (null = global) where the user holds the permission. */
const setup = ({
  current = "_all_",
  grants = [],
  listing = false,
  identityLoading = false,
  failing = false,
}: {
  current?: string;
  grants?: Array<string | null>;
  listing?: boolean;
  identityLoading?: boolean;
  failing?: boolean;
}) => {
  vi.mocked(useGetIdentity).mockReturnValue({
    data: identityLoading ? undefined : { id: "u-1" },
    isLoading: identityLoading,
  } as never);
  vi.mocked(useWorkspace).mockReturnValue({ current, isLoading: false });
  vi.mocked(useWorkspaceOptions).mockReturnValue({
    workspaces: LISTED.map((name) => ({ metadata: { name } })) as never,
    isLoading: listing,
  });
  custom.mockImplementation(async ({ payload }) => {
    if (failing) throw new Error("down");
    return { data: grants.includes(payload.workspace) };
  });
  const client = new QueryClient({
    logger: { log: () => {}, warn: () => {}, error: () => {} },
  });
  return renderHook(() => useHasWorkspacedPermission("alert:read"), {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
};

const asked = () =>
  custom.mock.calls.map(([request]) => request.payload.workspace);

const settled = async (result: { current: { isLoading: boolean } }) =>
  waitFor(() => expect(result.current.isLoading).toBe(false));

describe("useHasWorkspacedPermission", () => {
  beforeEach(() => {
    custom.mockReset();
  });

  it.each(["_all_", "b"])(
    "asks once for a global grant (workspace %s)",
    async (current) => {
      const { result } = setup({ current, grants: [null] });
      await settled(result);
      expect(result.current.allowed).toBe(true);
      expect(asked()).toEqual([null]);
      expect(custom.mock.calls[0][0]).toMatchObject({
        url: "/rpc/has_permission",
        payload: { user_uuid: "u-1", required_permission: "alert:read" },
      });
    },
  );

  it("keeps a global grant across a workspace switch, asking nothing more", async () => {
    const { result, rerender } = setup({ current: "b", grants: [null] });
    await settled(result);
    vi.mocked(useWorkspace).mockReturnValue({ current: "c", isLoading: false });
    rerender();
    expect(result.current).toEqual({ allowed: true, isLoading: false });
    expect(asked()).toEqual([null]);
  });

  it.each([
    { grants: ["b"], allowed: true },
    { grants: ["c"], allowed: false },
  ])(
    "in workspace b with grants $grants -> $allowed",
    async ({ grants, allowed }) => {
      const { result } = setup({ current: "b", grants });
      await settled(result);
      expect(result.current.allowed).toBe(allowed);
      expect(asked()).toEqual([null, "b"]);
    },
  );

  it("allows the all-workspaces view for a grant in one listed workspace, and stops there", async () => {
    const { result } = setup({ grants: ["a"] });
    await settled(result);
    expect(result.current.allowed).toBe(true);
    // The global check, then at most one batch of workspaces.
    expect(asked().length).toBeLessThanOrEqual(5);
  });

  it("refuses the all-workspaces view after asking every listed workspace", async () => {
    const { result } = setup({ grants: [] });
    await settled(result);
    expect(result.current.allowed).toBe(false);
    expect(asked().sort()).toEqual([...LISTED, null].sort());
  });

  it("is undecided while the user loads", () => {
    const { result } = setup({ identityLoading: true });
    expect(result.current).toEqual({ allowed: undefined, isLoading: true });
    expect(custom).not.toHaveBeenCalled();
  });

  it("asks only globally while the workspace list loads", async () => {
    const { result } = setup({ listing: true });
    await waitFor(() => expect(asked()).toEqual([null]));
    expect(result.current).toEqual({ allowed: undefined, isLoading: true });
  });

  it("refuses when a check fails", async () => {
    const { result } = setup({ current: "b", failing: true });
    await settled(result);
    expect(result.current.allowed).toBe(false);
  });
});
