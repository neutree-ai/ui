import { scopeFields } from "@/domains/role-assignment/lib/scope";
import { subjectFields } from "@/domains/role-assignment/lib/subject";
import type { RoleAssignmentSpec } from "@/domains/role-assignment/types";

const TEAM = "team";

/** The create page, preset to a policy the Team holds in its own scope. */
export const teamPolicyCreatePath = (team: string) =>
  `/role-assignments/create?${new URLSearchParams({ [TEAM]: team })}`;

/**
 * The spec fields a `teamPolicyCreatePath` link presets: the Team is the
 * subject, so the policy lists on its detail, and the scope.
 */
export const teamPolicyPrefill = (
  params: URLSearchParams,
): Partial<RoleAssignmentSpec> | undefined => {
  const team = params.get(TEAM);
  if (!team) return undefined;
  return {
    ...subjectFields("Team", {
      subject_kind: "Team",
      subject_name: team,
      user_id: null,
    }),
    ...scopeFields("team", { global: false, workspace: null, team }),
  };
};
