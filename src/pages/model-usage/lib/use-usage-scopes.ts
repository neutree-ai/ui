import { useMemo } from "react";
import {
  useReadableUsageOrgTree,
  useReadableUsageTeams,
} from "@/domains/organization/hooks/use-organization";
import { isProjectTeam } from "@/domains/organization/lib/team";
import {
  useHasGlobalPermission,
  useHasPermission,
} from "@/foundation/hooks/use-has-permission";
import { displayName } from "@/foundation/role/display-name";
import {
  groupOf,
  isOwnerScope,
  type UsageScope,
} from "@/pages/model-usage/lib/usage-scope";

const PLATFORM: UsageScope = { type: "platform" };

/**
 * The scopes the caller may open and the one `pickedScope` (from the URL)
 * resolves to. Model Usage and Cost share it, so both show the same data to
 * the same caller.
 */
export function useUsageScopes(pickedScope: UsageScope | null | undefined) {
  // Usage by group includes other users' usage: a global workspace:usage-read
  // reads the whole platform, org_unit:usage-read the departments the caller
  // manages. Everyone else sees the usage of the API keys they can read.
  const globalRead = useHasGlobalPermission("workspace:usage-read");
  const subtreeRead = useHasPermission("org_unit:usage-read");
  const canReadAllGroups = globalRead.allowed === true;
  const canReadGroups = canReadAllGroups || subtreeRead.allowed === true;

  const {
    roots,
    byId: nodesById,
    byName: nodesByName,
    isLoading: orgLoading,
  } = useReadableUsageOrgTree(canReadGroups);
  // The Teams the caller may open as a scope: the RPC refuses usage by Team
  // to everyone else.
  const {
    list: teamList,
    byName: teamsByName,
    isLoading: teamsLoading,
  } = useReadableUsageTeams();
  const hasScopes = canReadGroups || teamList.length > 0;

  // The page opens on the whole platform, on the first department of a
  // department admin, or on the first Team of a Team reader; null is the
  // usage of every API key the caller reads. Undefined until a scope is
  // picked.
  const firstRoot = roots[0]?.unit.metadata.name;
  // As the panel lists them: Teams before scenarios.
  const firstTeam =
    teamList.find((team) => !isProjectTeam(team)) ?? teamList[0];
  // Memoized: the scope keys the pages' heavier memos.
  const defaultScope = useMemo<UsageScope | null>(
    () =>
      canReadAllGroups
        ? PLATFORM
        : firstRoot
          ? { type: "orgUnit", name: firstRoot }
          : firstTeam
            ? {
                type: "team",
                name: firstTeam.metadata.name,
                label: displayName(firstTeam.metadata),
              }
            : null,
    [canReadAllGroups, firstRoot, firstTeam],
  );
  const picked = pickedScope === undefined ? defaultScope : pickedScope;
  // A Team named in the URL takes its label from the Teams the caller reads.
  const scope = useMemo<UsageScope | null>(() => {
    if (!picked) return null;
    const group = groupOf(picked);
    const allowed =
      picked.type === "platform" ||
      picked.type === "applications" ||
      (picked.type === "application" && !picked.from) ||
      group?.type === "unassigned"
        ? canReadAllGroups
        : canReadGroups || group?.type === "team";
    if (!allowed) return null;
    const labeled = <S extends UsageScope | null>(s: S): S => {
      const team = s?.type === "team" ? teamsByName.get(s.name) : undefined;
      return team ? { ...s, label: displayName(team.metadata) } : s;
    };
    return isOwnerScope(picked)
      ? { ...picked, from: labeled(picked.from) }
      : labeled(picked);
  }, [picked, canReadAllGroups, canReadGroups, teamsByName]);

  return {
    scope,
    canReadAllGroups,
    canReadGroups,
    hasScopes,
    roots,
    nodesById,
    nodesByName,
    teamList,
    teamsByName,
    orgLoading,
    teamsLoading,
    /** Until true the scope may still change. */
    settled:
      !globalRead.isLoading &&
      !subtreeRead.isLoading &&
      !orgLoading &&
      !teamsLoading,
  };
}
