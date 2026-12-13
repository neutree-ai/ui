import { describe, expect, it } from "vitest";
import {
  isTeamAdminRole,
  roleOptions,
  scopeNameError,
  scopeWrites,
  subjectNameError,
  userIdError,
  workspaceError,
} from "./role-assignment-form";

const global = { global: true, workspace: null, org_unit: null };

describe("scopeWrites", () => {
  it("leaves team out while no Team scope is in play", () => {
    expect(scopeWrites("org_unit", global)).toEqual({
      global: false,
      workspace: null,
      org_unit: "",
    });
  });

  it("writes team for a Team scope and when the server sent the field", () => {
    expect(scopeWrites("team", global)).toMatchObject({ team: "" });
    expect(scopeWrites("global", { ...global, team: null })).toMatchObject({
      team: null,
    });
  });
});

describe("roleOptions", () => {
  const roles = [
    { metadata: { name: "viewer" } },
    { metadata: { name: "team-admin" }, spec: { preset_key: "team-admin" } },
  ];
  const names = (options: { value: string }[]) =>
    options.map((option) => option.value);

  it("offers the Team administrator preset to a global administrator only", () => {
    expect(
      names(roleOptions(roles, { isGlobalAdmin: true, currentRole: "" })),
    ).toEqual(["viewer", "team-admin"]);
    expect(
      names(roleOptions(roles, { isGlobalAdmin: false, currentRole: "" })),
    ).toEqual(["viewer"]);
  });

  it("keeps the preset an assignment already holds", () => {
    expect(
      names(
        roleOptions(roles, { isGlobalAdmin: false, currentRole: "team-admin" }),
      ),
    ).toEqual(["viewer", "team-admin"]);
  });
});

describe("isTeamAdminRole", () => {
  it("reads the preset, not the name", () => {
    const roles = [
      { metadata: { name: "team-admin" }, spec: {} },
      { metadata: { name: "lead" }, spec: { preset_key: "team-admin" } },
    ];
    expect(isTeamAdminRole(roles, "lead")).toBe(true);
    expect(isTeamAdminRole(roles, "team-admin")).toBe(false);
  });
});

describe("field errors", () => {
  it("requires a user for a User subject only", () => {
    expect(userIdError({}, "")).toBe(
      "role_assignments.validation.userRequired",
    );
    expect(userIdError({ subject_kind: "Team" }, null)).toBeUndefined();
  });

  it("requires a nonblank group name, worded by kind", () => {
    expect(subjectNameError("Team", " ")).toBe(
      "role_assignments.validation.teamRequired",
    );
    expect(subjectNameError("OrgUnit", null)).toBe(
      "role_assignments.validation.orgUnitRequired",
    );
    expect(subjectNameError("Team", "sre")).toBeUndefined();
  });

  it("requires a nonblank workspace for a workspace scope only", () => {
    const workspace = { ...global, global: false };
    expect(workspaceError(workspace, " ")).toBe(
      "role_assignments.validation.workspaceRequired",
    );
    expect(workspaceError(global, "")).toBeUndefined();
  });

  it("refuses a blank department or Team scope but passes null", () => {
    expect(scopeNameError("org_unit", "")).toBe(
      "role_assignments.validation.orgUnitRequired",
    );
    expect(scopeNameError("team", " ")).toBe(
      "role_assignments.validation.teamRequired",
    );
    expect(scopeNameError("team", null)).toBeUndefined();
  });
});
