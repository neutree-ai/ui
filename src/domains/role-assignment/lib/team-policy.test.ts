import { describe, expect, it } from "vitest";
import {
  teamPolicyCreatePath,
  teamPolicyPrefill,
  teamPolicyScopeWrites,
  teamPolicyTeam,
} from "./team-policy";

const prefillOf = (path: string) =>
  teamPolicyPrefill(teamPolicyTeam(new URLSearchParams(path.split("?")[1])));

describe("team policy link", () => {
  it("presets the Team as subject only", () => {
    expect(prefillOf(teamPolicyCreatePath("ml ops"))).toEqual({
      subject_kind: "Team",
      subject_name: "ml ops",
      user_id: null,
    });
  });

  it("presets nothing without a Team", () => {
    expect(prefillOf("/role-assignments/create")).toBeUndefined();
    expect(prefillOf("/role-assignments/create?team=")).toBeUndefined();
  });
});

const GLOBAL = { global: true, workspace: null, org_unit: null };
const IN_TEAM = { global: false, workspace: null, org_unit: null, team: "ml" };

describe("teamPolicyScopeWrites", () => {
  it.each([
    {
      name: "a team-admin role moves to the Team",
      teamAdmin: true,
      current: GLOBAL,
      writes: IN_TEAM,
    },
    {
      name: "another role moves back to global",
      teamAdmin: false,
      current: IN_TEAM,
      writes: { ...GLOBAL, team: null },
    },
  ])("$name", ({ teamAdmin, current, writes }) => {
    expect(teamPolicyScopeWrites("ml", teamAdmin, current)).toEqual(writes);
  });
});
