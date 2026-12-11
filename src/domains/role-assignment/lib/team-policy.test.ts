import { describe, expect, it } from "vitest";
import { teamPolicyCreatePath, teamPolicyPrefill } from "./team-policy";

const prefillOf = (path: string) =>
  teamPolicyPrefill(new URLSearchParams(path.split("?")[1]));

describe("team policy link", () => {
  it("presets the Team as subject and scope", () => {
    expect(prefillOf(teamPolicyCreatePath("ml ops"))).toEqual({
      subject_kind: "Team",
      subject_name: "ml ops",
      user_id: null,
      global: false,
      workspace: null,
      org_unit: null,
      team: "ml ops",
    });
  });

  it("presets nothing without a Team", () => {
    expect(prefillOf("/role-assignments/create")).toBeUndefined();
    expect(prefillOf("/role-assignments/create?team=")).toBeUndefined();
  });
});
