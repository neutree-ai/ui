import { useMemo } from "react";
import {
  useOrgUnitMembers,
  useTeamMembers,
} from "@/domains/organization/hooks/use-organization";
import type { OrgTreeNode } from "@/domains/organization/lib/org-tree";
import type { Team } from "@/domains/organization/types";
import { profileDisplayName } from "@/foundation/role/user-identity";
import type {
  ScopeMember,
  UsageScope,
} from "@/pages/model-usage/lib/usage-scope";

/**
 * The scope group's current members, so a breakdown lists those who used
 * nothing too. A department lists its direct members only: the members of
 * its sub-departments are counted in their department's row.
 */
export function useScopeMembers(
  scope: UsageScope | null,
  nodesByName: ReadonlyMap<string, OrgTreeNode>,
  teamsByName: ReadonlyMap<string, Team>,
): ScopeMember[] {
  const memberUnit = scope?.type === "orgUnit" ? scope.name : undefined;
  const memberTeam = scope?.type === "team" ? scope.name : undefined;
  const unitMembers = useOrgUnitMembers(
    memberUnit ? nodesByName.get(memberUnit)?.unit.id : undefined,
    false,
  );
  const teamMembers = useTeamMembers(
    memberTeam ? teamsByName.get(memberTeam)?.id : undefined,
  );
  return useMemo(
    () =>
      (memberUnit ? unitMembers.members : memberTeam ? teamMembers.members : [])
        .filter((member) => member.user_profiles)
        .map((member) => ({
          id: member.user_id,
          // biome-ignore lint/style/noNonNullAssertion: filtered above
          label: profileDisplayName(member.user_profiles!.metadata),
        })),
    [memberUnit, memberTeam, unitMembers.members, teamMembers.members],
  );
}
