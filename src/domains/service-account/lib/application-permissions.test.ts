import { describe, expect, it } from "vitest";
import {
  appPermissionRoleChoices,
  appPermissionsInput,
  appPermissionsView,
  appPermissionWorkspaceChoices,
  isManagementRole,
} from "@/domains/service-account/lib/application-permissions";

describe("isManagementRole", () => {
  it("flags roles that manage access", () => {
    expect(isManagementRole(["system:admin"])).toBe(true);
    expect(isManagementRole(["role:read", "role_assignment:create"])).toBe(
      true,
    );
    expect(isManagementRole(["team:read", "service_account:create"])).toBe(
      true,
    );
  });

  it("passes roles that only use or read", () => {
    expect(isManagementRole(["model:invoke", "workspace:read"])).toBe(false);
    expect(isManagementRole(["endpoint:create", "user_profile:read"])).toBe(
      false,
    );
    expect(isManagementRole(undefined)).toBe(false);
  });
});

describe("appPermissionsView", () => {
  it("reads null workspaces as every workspace", () => {
    expect(
      appPermissionsView({ roles: ["r"], workspaces: null, is_default: true }),
    ).toEqual({
      roles: ["r"],
      allWorkspaces: true,
      workspaces: [],
      isDefault: true,
    });
  });

  it("keeps an explicit empty workspace list", () => {
    expect(
      appPermissionsView({ roles: [], workspaces: [], is_default: false }),
    ).toMatchObject({ allWorkspaces: false, workspaces: [], isDefault: false });
  });
});

it("sends every workspace as null and a selection as given", () => {
  expect(
    appPermissionsInput({
      roles: ["r"],
      allWorkspaces: true,
      workspaces: ["w"],
    }),
  ).toEqual({ roles: ["r"], workspaces: null });
  expect(
    appPermissionsInput({ roles: [], allWorkspaces: false, workspaces: [] }),
  ).toEqual({ roles: [], workspaces: [] });
});

it("offers non-management roles plus granted ones, sorted and unique", () => {
  const roles = [
    { metadata: { name: "viewer" }, spec: { permissions: ["model:invoke"] } },
    { metadata: { name: "admin" }, spec: { permissions: ["system:admin"] } },
    { metadata: { name: "invoker" } },
  ];
  expect(appPermissionRoleChoices(roles, ["viewer", "legacy"])).toEqual([
    "invoker",
    "legacy",
    "viewer",
  ]);
});

it("offers live workspaces plus granted ones, sorted and unique", () => {
  const workspaces = [
    { metadata: { name: "prod", deletion_timestamp: null } },
    { metadata: { name: "old", deletion_timestamp: "2026-01-01T00:00:00Z" } },
  ];
  expect(appPermissionWorkspaceChoices(workspaces, ["prod", "gone"])).toEqual([
    "gone",
    "prod",
  ]);
});
