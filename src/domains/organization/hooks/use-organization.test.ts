import { useCustom } from "@refinedev/core";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mutateAsync = vi.fn();

vi.mock("@refinedev/core", () => ({
  useCustom: vi.fn(),
  useList: vi.fn(),
  useInvalidate: () => vi.fn(),
  useCustomMutation: () => ({ mutateAsync, isLoading: false }),
}));

import {
  MembershipOutOfScopeError,
  useAssignOrgUnit,
  useCreateTeamMemberships,
  useReadableUsageOrgTree,
} from "./use-organization";

describe("useAssignOrgUnit", () => {
  beforeEach(() => mutateAsync.mockReset());

  const assign = () => renderHook(() => useAssignOrgUnit("u-1")).result.current;

  it("writes the membership row of the user", async () => {
    mutateAsync.mockResolvedValue({ data: [{ user_id: "u-1" }] });
    await assign().create(2);
    await assign().update(3);
    await assign().remove();
    expect(
      mutateAsync.mock.calls.map(([{ url, method, values }]) => ({
        url,
        method,
        values,
      })),
    ).toEqual([
      {
        url: "/org_unit_members",
        method: "post",
        values: { user_id: "u-1", org_unit_id: 2 },
      },
      {
        url: "/org_unit_members?user_id=eq.u-1",
        method: "patch",
        values: { org_unit_id: 3 },
      },
      { url: "/org_unit_members?user_id=eq.u-1", method: "delete", values: {} },
    ]);
  });

  it.each([
    ["update", (a: ReturnType<typeof assign>) => a.update(2)],
    ["remove", (a: ReturnType<typeof assign>) => a.remove()],
  ])("reports a %s that changed no row", async (_, call) => {
    mutateAsync.mockResolvedValue({ data: [] });
    await expect(call(assign())).rejects.toBeInstanceOf(
      MembershipOutOfScopeError,
    );
  });

  it("never reports a create as out of scope", async () => {
    mutateAsync.mockResolvedValue({ data: [] });
    await expect(assign().create(2)).resolves.toBeUndefined();
  });
});

describe("useCreateTeamMemberships", () => {
  beforeEach(() => mutateAsync.mockReset());

  it("posts each selected Team and continues after a refused membership", async () => {
    const denied = new Error("denied");
    mutateAsync
      .mockResolvedValueOnce({ data: [{ team_id: 2, user_id: "u-1" }] })
      .mockRejectedValueOnce(denied)
      .mockResolvedValueOnce({ data: [{ team_id: 4, user_id: "u-1" }] });
    const { result } = renderHook(() => useCreateTeamMemberships());

    await expect(result.current("u-1", [2, 3, 4])).resolves.toEqual([
      { teamId: 3, cause: denied },
    ]);
    expect(
      mutateAsync.mock.calls.map(([{ url, method, values }]) => ({
        url,
        method,
        values,
      })),
    ).toEqual(
      [2, 3, 4].map((team_id) => ({
        url: "/team_members",
        method: "post",
        values: [{ team_id, user_id: "u-1" }],
      })),
    );
  });

  it("sends no request for an empty selection", async () => {
    const { result } = renderHook(() => useCreateTeamMemberships());
    await expect(result.current("u-1", [])).resolves.toEqual([]);
    expect(mutateAsync).not.toHaveBeenCalled();
  });
});

describe("useReadableUsageOrgTree", () => {
  const unit = (id: number, name: string, path: string, parent = "") => ({
    id,
    api_version: "v1",
    kind: "OrgUnit",
    metadata: { name, display_name: name.toUpperCase() },
    spec: { identity_source: "ldap", external_id: name, parent },
    path,
  });

  beforeEach(() => vi.mocked(useCustom).mockReset());

  it("builds the tree from the usage RPC, not the org_units table", () => {
    vi.mocked(useCustom).mockReturnValue({
      data: {
        data: [unit(1, "rd", "/1/"), unit(2, "backend", "/1/2/", "rd")],
      },
      isLoading: false,
    } as unknown as ReturnType<typeof useCustom>);

    const { result } = renderHook(() => useReadableUsageOrgTree(true));

    expect(vi.mocked(useCustom).mock.calls[0][0]).toMatchObject({
      url: "/rpc/get_readable_usage_org_units",
      method: "post",
      config: { payload: {} },
      queryOptions: { enabled: true },
    });
    expect(result.current.roots.map((n) => n.label)).toEqual(["RD"]);
    expect(result.current.roots[0].children.map((n) => n.label)).toEqual([
      "BACKEND",
    ]);
    expect(result.current.byName.get("backend")?.pathLabel).toBe(
      "RD / BACKEND",
    );
  });

  it("sends no request and reports no loading when disabled", () => {
    vi.mocked(useCustom).mockReturnValue({
      data: undefined,
      isLoading: true,
    } as unknown as ReturnType<typeof useCustom>);

    const { result } = renderHook(() => useReadableUsageOrgTree(false));

    expect(vi.mocked(useCustom).mock.calls[0][0]).toMatchObject({
      queryOptions: { enabled: false },
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.roots).toEqual([]);
  });
});
