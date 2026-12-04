import { useMemo } from "react";
import type { OrgTreeNode } from "@/domains/organization/lib/org-tree";
import { isProjectTeam } from "@/domains/organization/lib/team";
import type { Team } from "@/domains/organization/types";
import { useTranslation } from "@/foundation/lib/i18n";
import {
  scopeTrail,
  type UsageScope,
} from "@/pages/model-usage/lib/usage-scope";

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

  const heading = useMemo(() => {
    if (!scope || scope.type === "platform") return title;
    const named = (kind: string, name: string) =>
      t(`model_usage.heading.${kind}`, { title, name });
    switch (scope.type) {
      case "applications":
        return named(
          "applications",
          t("model_usage.scope.applicationsNoDepartment"),
        );
      case "unassigned":
        return named("unassigned", t("model_usage.scope.unassigned"));
      case "orgUnit":
        return named(
          "department",
          nodesByName.get(scope.name)?.label ?? scope.name,
        );
      case "team": {
        const team = teamsByName.get(scope.name);
        return named(
          team && isProjectTeam(team) ? "scenario" : "team",
          scope.label,
        );
      }
      case "user":
        return named("user", scope.label);
      case "application":
        return named("application", scope.label);
    }
  }, [scope, title, nodesByName, teamsByName, t]);

  return { trail, heading };
}
