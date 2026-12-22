import { describe, expect, it } from "vitest";
import type { Team } from "@/domains/organization/types";
import {
  isManualTeam,
  isProjectTeam,
  isProjectTeamName,
  isTeamFormUnchanged,
  liveAssignmentCount,
  manualTeamOptions,
  matchesTeamKind,
  TEAM_KIND_LABEL,
  teamDeleteState,
  teamFormDefaults,
  teamSource,
  validateTeamName,
  withProjectLabel,
} from "./team";

describe("project label", () => {
  const team = (labels?: Record<string, string>) =>
    ({ metadata: { name: "t", labels } }) as unknown as Team;

  it("tells project Teams from others", () => {
    expect(isProjectTeam(team({ [TEAM_KIND_LABEL]: "project" }))).toBe(true);
    expect(isProjectTeam(team({ [TEAM_KIND_LABEL]: "other" }))).toBe(false);
    expect(isProjectTeam(team())).toBe(false);
  });

  it("tells a project Team by name, and an unknown name is none", () => {
    const teams = new Map([
      ["p", team({ [TEAM_KIND_LABEL]: "project" })],
      ["t", team()],
    ]);
    expect(isProjectTeamName(teams, "p")).toBe(true);
    expect(isProjectTeamName(teams, "t")).toBe(false);
    expect(isProjectTeamName(teams, "missing")).toBe(false);
  });

  it("filters by kind", () => {
    const project = team({ [TEAM_KIND_LABEL]: "project" });
    expect(matchesTeamKind(project, "all")).toBe(true);
    expect(matchesTeamKind(project, "project")).toBe(true);
    expect(matchesTeamKind(project, "team")).toBe(false);
    expect(matchesTeamKind(team(), "team")).toBe(true);
    expect(matchesTeamKind(team(), "project")).toBe(false);
  });

  it("sets and removes the label, keeping the others", () => {
    expect(withProjectLabel({ a: "b" }, true)).toEqual({
      a: "b",
      [TEAM_KIND_LABEL]: "project",
    });
    expect(
      withProjectLabel({ a: "b", [TEAM_KIND_LABEL]: "project" }, false),
    ).toEqual({ a: "b" });
    expect(withProjectLabel(null, false)).toEqual({});
  });
});

describe("isManualTeam", () => {
  it("tells manual Teams from synced ones", () => {
    const spec = (s: Team["spec"]) => ({ spec: s });
    expect(isManualTeam(spec(null))).toBe(true);
    expect(
      isManualTeam(spec({ identity_source: null, external_id: null })),
    ).toBe(true);
    expect(isManualTeam(spec({ identity_source: "", external_id: "" }))).toBe(
      true,
    );
    expect(
      isManualTeam(spec({ identity_source: "corp", external_id: "g1" })),
    ).toBe(false);
    expect(
      teamSource(spec({ identity_source: "corp", external_id: "g1" })),
    ).toBe("corp");
    expect(teamSource(spec(null))).toBe("");
  });
});

describe("validateTeamName", () => {
  it("accepts a valid name", () => {
    expect(validateTeamName("platform")).toBeUndefined();
    expect(validateTeamName("ml.infra-2")).toBeUndefined();
    // Not 12 hex digits: allowed.
    expect(validateTeamName("team-0123456789a")).toBeUndefined();
  });

  it("refuses what the database refuses", () => {
    expect(validateTeamName("")).toBe("required");
    expect(validateTeamName("Platform")).toBe("format");
    expect(validateTeamName("-a")).toBe("format");
    expect(validateTeamName("a".repeat(64))).toBe("tooLong");
    expect(validateTeamName("corp-0123456789ab")).toBe("reserved");
  });
});

const makeTeam = (
  id: number,
  opts: { displayName?: string; project?: boolean; source?: string } = {},
): Team =>
  ({
    id,
    metadata: {
      name: `team-${id}`,
      display_name: opts.displayName,
      labels: opts.project ? { [TEAM_KIND_LABEL]: "project" } : undefined,
    },
    spec: opts.source
      ? { identity_source: opts.source, external_id: `g${id}` }
      : null,
  }) as unknown as Team;

describe("Team form", () => {
  it("starts blank, or from the Team", () => {
    expect(teamFormDefaults(undefined, true)).toEqual({
      name: "",
      displayName: "",
      project: true,
    });
    expect(
      teamFormDefaults(
        makeTeam(1, { displayName: "Ops", project: true }),
        false,
      ),
    ).toEqual({ name: "team-1", displayName: "Ops", project: true });
  });

  it("is unchanged until the trimmed display name or the mark differs", () => {
    const team = makeTeam(1, { displayName: "Ops" });
    expect(
      isTeamFormUnchanged(team, { displayName: " Ops ", project: false }),
    ).toBe(true);
    expect(
      isTeamFormUnchanged(team, { displayName: "Ops2", project: false }),
    ).toBe(false);
    expect(
      isTeamFormUnchanged(team, { displayName: "Ops", project: true }),
    ).toBe(false);
  });
});

describe("manualTeamOptions", () => {
  it("lists manual Teams only, marking the selected names", () => {
    const teams = [
      makeTeam(1, { displayName: "Ops", project: true }),
      makeTeam(2, { source: "corp" }),
      makeTeam(3),
    ];
    expect(manualTeamOptions(teams, ["team-3"])).toEqual([
      { id: 1, name: "team-1", label: "Ops", project: true, selected: false },
      {
        id: 3,
        name: "team-3",
        label: "team-3",
        project: false,
        selected: true,
      },
    ]);
  });
});

describe("Team delete check", () => {
  it("counts only assignments not being deleted", () => {
    const row = (deletion_timestamp: string | null) => ({
      metadata: { deletion_timestamp },
    });
    expect(liveAssignmentCount([row(null), row("2026-01-01T00:00:00Z")])).toBe(
      1,
    );
  });

  it.each([
    [
      undefined,
      { assignments: 0, blocked: false, checking: false, policyHint: false },
    ],
    [
      { roleAssignments: 0, hasPolicy: true, isLoading: true },
      { assignments: 0, blocked: false, checking: true, policyHint: false },
    ],
    [
      { roleAssignments: 2, hasPolicy: true, isLoading: false },
      { assignments: 2, blocked: true, checking: false, policyHint: false },
    ],
    [
      { roleAssignments: 0, hasPolicy: true, isLoading: false },
      { assignments: 0, blocked: false, checking: false, policyHint: true },
    ],
  ])("shows %o as %o", (check, state) => {
    expect(teamDeleteState(check)).toEqual(state);
  });
});
