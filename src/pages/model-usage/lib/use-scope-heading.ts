import { useMemo } from "react";
import type { OrgTreeNode } from "@/domains/organization/lib/org-tree";
import { isProjectTeamName } from "@/domains/organization/lib/team";
import type { Team } from "@/domains/organization/types";
import { useTranslation } from "@/foundation/lib/i18n";
import {
  scopeTrail,
  type UsageScope,
} from "@/pages/model-usage/lib/usage-scope";
import type { NameKind } from "@/pages/model-usage/lib/usage-series";

/**
 * What the page heading shows: the page title, then the scope's name and its
 * type. The platform has no name; the entries that are no department have no
 * type.
 */
export type ScopeHeading = {
  title: string;
  name?: string;
  kind?: NameKind;
};

/**
 * The page heading and breadcrumb of a scope. The heading names what the page
 * is counting: the breadcrumb leads away from the scope, so it cannot be the
 * only place that says which it is.
 */
export function useScopeHeading(
  title: string,
  scope: UsageScope | null,
  {
    canReadAllGroups,
    nodesByName,
    nodesById,
    teamsByName,
  }: {
    canReadAllGroups: boolean;
    nodesByName: ReadonlyMap<string, OrgTreeNode>;
    nodesById: ReadonlyMap<number, OrgTreeNode>;
    teamsByName: ReadonlyMap<string, Team>;
  },
) {
  const { t } = useTranslation();
  const trail = useMemo(
    () =>
      scopeTrail(scope, {
        canReadAllGroups,
        nodesByName,
        nodesById,
        platformLabel: t("model_usage.scope.platform"),
        applicationsLabel: t("model_usage.scope.applications"),
        unassignedLabel: t("model_usage.scope.unassigned"),
      }),
    [scope, canReadAllGroups, nodesByName, nodesById, t],
  );

  const heading = useMemo((): ScopeHeading => {
    const named = (): Omit<ScopeHeading, "title"> => {
      switch (scope?.type) {
        case undefined:
        case "platform":
          return {};
        case "applications":
          return { name: t("model_usage.scope.applications") };
        case "unassigned":
          return { name: t("model_usage.scope.unassigned") };
        case "orgUnit":
          return {
            name: nodesByName.get(scope.name)?.label ?? scope.name,
            kind: "department",
          };
        case "team":
          return {
            name: scope.label,
            kind: isProjectTeamName(teamsByName, scope.name)
              ? "scenario"
              : "team",
          };
        case "user":
          return { name: scope.label, kind: "user" };
        case "application":
          return { name: scope.label, kind: "application" };
      }
    };
    return { title, ...named() };
  }, [scope, title, nodesByName, teamsByName, t]);

  return { trail, heading };
}
