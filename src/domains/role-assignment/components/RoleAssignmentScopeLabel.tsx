import type { ReactNode } from "react";
import { scopeTargetOf } from "@/domains/role-assignment/lib/scope";
import type { RoleAssignmentSpec } from "@/domains/role-assignment/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { ShowButton } from "@/foundation/scene/ShowButton";

type RoleAssignmentScopeLabelProps = {
  spec: RoleAssignmentSpec;
  /** Renders the department; the page supplies it from the organization domain. */
  renderOrgUnit?: (name: string) => ReactNode;
  /** Renders the Team, likewise. */
  renderTeam?: (name: string) => ReactNode;
};

/** "Global", "Workspace: <name>", "Subtree: <department>" or "Team: <team>". */
export function RoleAssignmentScopeLabel({
  spec,
  renderOrgUnit = (name) => name,
  renderTeam = (name) => name,
}: RoleAssignmentScopeLabelProps) {
  const { t } = useTranslation();
  const { scope, name } = scopeTargetOf(spec);

  if (scope === "global") {
    return (
      <span data-testid="role-assignment-scope">
        {t("role_assignments.options.global")}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1"
      data-testid="role-assignment-scope"
    >
      {scope === "workspace" ? (
        <>
          {t("role_assignments.scope.workspace")}
          <ShowButton
            recordItemId={name}
            meta={{}}
            variant="link"
            resource="workspaces"
          >
            {name}
          </ShowButton>
        </>
      ) : scope === "team" ? (
        <>
          {t("role_assignments.scope.team")}
          {renderTeam(name)}
        </>
      ) : (
        <>
          {t("role_assignments.scope.orgUnit")}
          {renderOrgUnit(name)}
        </>
      )}
    </span>
  );
}
