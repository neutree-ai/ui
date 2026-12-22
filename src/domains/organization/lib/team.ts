import type {
  Team,
  TeamDeleteCheck,
  TeamFormValues,
} from "@/domains/organization/types";
import { displayName } from "@/foundation/role/display-name";
import { isValidResourceName } from "@/foundation/role/validate";
import type { LabeledScope } from "@/foundation/types/group-scope";

/** The identity source a Team was synced from; "" for a manual Team. */
export const teamSource = (team: Pick<Team, "spec">): string =>
  team.spec?.identity_source?.trim() ?? "";

/**
 * A project is an ordinary Team marked with this label; only the UI tells
 * them apart.
 */
export const TEAM_KIND_LABEL = "neutree.ai/team-kind";
const TEAM_KIND_PROJECT = "project";

export const isProjectTeam = (team: Pick<Team, "metadata">): boolean =>
  team.metadata?.labels?.[TEAM_KIND_LABEL] === TEAM_KIND_PROJECT;

/** Whether the Team of this name is a project; false for an unknown name. */
export const isProjectTeamName = (
  teamsByName: ReadonlyMap<string, Pick<Team, "metadata">>,
  name: string,
): boolean => {
  const team = teamsByName.get(name);
  return !!team && isProjectTeam(team);
};

export type TeamKindFilter = "all" | "project" | "team";

export const matchesTeamKind = (
  team: Pick<Team, "metadata">,
  kind: TeamKindFilter,
): boolean => kind === "all" || isProjectTeam(team) === (kind === "project");

/** Sets or removes the project label, keeping the other labels. */
export function withProjectLabel(
  labels: Record<string, string> | null | undefined,
  project: boolean,
): Record<string, string> {
  const { [TEAM_KIND_LABEL]: _kind, ...rest } = labels ?? {};
  return project ? { ...rest, [TEAM_KIND_LABEL]: TEAM_KIND_PROJECT } : rest;
}

export const isManualTeam = (team: Pick<Team, "spec">): boolean =>
  teamSource(team) === "" && !team.spec?.external_id?.trim();

// Sync names its Teams "<source>-<12 hex>"; the database refuses that ending
// for a manual Team (10288).
const RESERVED_SUFFIX = /-[0-9a-f]{12}$/;
const NAME_MAX_LENGTH = 63;

export type TeamNameError = "required" | "format" | "tooLong" | "reserved";

/** Checks a new Team's metadata.name the way the database does. */
export function validateTeamName(name: string): TeamNameError | undefined {
  if (!name) return "required";
  if (name.length > NAME_MAX_LENGTH) return "tooLong";
  if (!isValidResourceName(name)) return "format";
  if (RESERVED_SUFFIX.test(name)) return "reserved";
  return undefined;
}

export const teamScope = (
  team: Pick<Team, "id" | "metadata">,
): LabeledScope => ({
  kind: "Team",
  name: team.metadata.name,
  id: team.id,
  label: displayName(team.metadata),
});

/** The create / edit dialog's starting values: blank, or the Team's own. */
export const teamFormDefaults = (
  team: Team | undefined,
  initialProject: boolean,
): TeamFormValues => ({
  name: team?.metadata.name ?? "",
  displayName: team?.metadata.display_name ?? "",
  project: team ? isProjectTeam(team) : initialProject,
});

/** Whether trimmed edits leave a Team's display name and project mark as stored. */
export const isTeamFormUnchanged = (
  team: Team,
  values: Pick<TeamFormValues, "displayName" | "project">,
): boolean =>
  values.displayName.trim() === (team.metadata.display_name ?? "").trim() &&
  values.project === isProjectTeam(team);

type ManualTeamOption = {
  id: number;
  /** metadata.name, what the field stores. */
  name: string;
  label: string;
  project: boolean;
  selected: boolean;
};

/** The manual Teams a new user can join, marked by the stored selection. */
export const manualTeamOptions = (
  teams: Team[],
  selected: string[],
): ManualTeamOption[] =>
  teams.filter(isManualTeam).map((team) => ({
    id: team.id,
    name: team.metadata.name,
    label: displayName(team.metadata),
    project: isProjectTeam(team),
    selected: selected.includes(team.metadata.name),
  }));

/** Role assignments not being deleted; the server ignores the others too. */
export const liveAssignmentCount = (
  rows: { metadata: { deletion_timestamp?: string | null } }[],
): number => rows.filter((row) => !row.metadata.deletion_timestamp).length;

/** What the delete dialog shows for a Team's delete check. */
export const teamDeleteState = (check: TeamDeleteCheck | undefined) => {
  const assignments = check?.roleAssignments ?? 0;
  const checking = !!check?.isLoading;
  return {
    assignments,
    blocked: assignments > 0,
    checking,
    /** The Team's model access policy goes with it. */
    policyHint: !checking && assignments === 0 && !!check?.hasPolicy,
  };
};
