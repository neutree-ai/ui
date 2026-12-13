import { scopeWrites } from "@/domains/role-assignment/lib/role-assignment-form";
import { subjectFields } from "@/domains/role-assignment/lib/subject";
import type { RoleAssignmentSpec } from "@/domains/role-assignment/types";

type ScopeSpec = Pick<
  RoleAssignmentSpec,
  "global" | "workspace" | "org_unit" | "team"
>;

const TEAM = "team";

/** The create page, preset to a policy the Team holds. */
export const teamPolicyCreatePath = (team: string) =>
  `/role-assignments/create?${new URLSearchParams({ [TEAM]: team })}`;

/** The Team a `teamPolicyCreatePath` link names, if any. */
export const teamPolicyTeam = (params: URLSearchParams) =>
  params.get(TEAM) || undefined;

/**
 * The spec fields a policy created from `team` presets: the Team is the
 * subject, so the policy lists on its detail. The scope follows the role
 * (`teamPolicyScopeWrites`).
 */
export const teamPolicyPrefill = (
  team: string | undefined,
): Partial<RoleAssignmentSpec> | undefined => {
  if (!team) return undefined;
  return subjectFields("Team", {
    subject_kind: "Team",
    subject_name: team,
    user_id: null,
  });
};

/**
 * The scope a policy created from a Team takes for its role: a Team
 * administrator role is scoped to the Team, any other role is global. A Team
 * scope grants only the Team's own permissions (applications, usage,
 * members), never in a workspace, so model-invoker scoped to a Team would
 * grant nothing.
 */
export const teamPolicyScopeWrites = (
  team: string,
  teamAdmin: boolean,
  current: ScopeSpec,
): Partial<ScopeSpec> =>
  teamAdmin
    ? { ...scopeWrites("team", current), team }
    : scopeWrites("global", current);
