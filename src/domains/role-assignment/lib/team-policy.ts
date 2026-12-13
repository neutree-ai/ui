import { subjectFields } from "@/domains/role-assignment/lib/subject";
import type { RoleAssignmentSpec } from "@/domains/role-assignment/types";

const TEAM = "team";

/** The create page, preset to a policy the Team holds. */
export const teamPolicyCreatePath = (team: string) =>
  `/role-assignments/create?${new URLSearchParams({ [TEAM]: team })}`;

/**
 * The spec fields a `teamPolicyCreatePath` link presets: the Team is the
 * subject, so the policy lists on its detail. The scope keeps the form's
 * default: a Team scope grants only on the Team itself (its applications and
 * usage), never in a workspace, so a role such as model-invoker would grant
 * nothing there.
 */
export const teamPolicyPrefill = (
  params: URLSearchParams,
): Partial<RoleAssignmentSpec> | undefined => {
  const team = params.get(TEAM);
  if (!team) return undefined;
  return subjectFields("Team", {
    subject_kind: "Team",
    subject_name: team,
    user_id: null,
  });
};
