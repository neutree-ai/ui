import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import type { GroupRenderers } from "@/domains/role-assignment/components/RoleAssignmentSubjectLabel";
import { RoleAssignmentTable } from "@/domains/role-assignment/components/RoleAssignmentTable";
import { useGroupRoleAssignments } from "@/domains/role-assignment/hooks/use-role-assignments";
import { teamPolicyCreatePath } from "@/domains/role-assignment/lib/team-policy";
import {
  useHasGlobalPermission,
  useHasPermission,
} from "@/foundation/hooks/use-has-permission";
import { useTranslation } from "@/foundation/lib/i18n";
import { getErrorMessage } from "@/foundation/scene/error-message";
import { ShowPage } from "@/foundation/scene/ShowPage";

/**
 * A new policy for the Team, to whoever may grant one: a Team subject and
 * scope need global role_assignment:create and team:read.
 */
function TeamPolicyCreateAction({ team }: { team: string }) {
  const { t } = useTranslation();
  const { allowed: canCreate } = useHasGlobalPermission(
    "role_assignment:create",
  );
  const { allowed: canReadTeams } = useHasGlobalPermission("team:read");
  if (canCreate !== true || canReadTeams !== true) return null;
  return (
    <Button size="sm" variant="outline" asChild>
      <Link to={teamPolicyCreatePath(team)}>
        <Plus className="mr-1 h-4 w-4" />
        {t("buttons.create")}
      </Link>
    </Button>
  );
}

/**
 * The role assignments a Team or an OrgUnit holds. A Team's are readable with
 * a global role_assignment:read only; an OrgUnit's also with a subtree grant
 * that covers it, so the section shows for any scope and RLS filters rows.
 */
export function GroupRoleAssignments({
  kind,
  name,
  renderOrgUnit,
  renderTeam,
}: {
  kind: "Team" | "OrgUnit";
  name: string;
} & Required<GroupRenderers>) {
  const { t } = useTranslation();
  const { allowed: global } = useHasGlobalPermission("role_assignment:read");
  const { allowed: anyScope } = useHasPermission("role_assignment:read");
  const canRead = (kind === "Team" ? global : anyScope) === true;
  const { rows, isLoading, error } = useGroupRoleAssignments(
    kind,
    name,
    canRead,
  );

  if (!canRead) return null;

  return (
    <ShowPage.Section
      title={t("role_assignments.group.title")}
      hint={t(
        kind === "Team"
          ? "role_assignments.group.hint.Team"
          : "role_assignments.group.hint.OrgUnit",
      )}
      data-testid="group-role-assignments"
      actions={kind === "Team" && <TeamPolicyCreateAction team={name} />}
    >
      <RoleAssignmentTable
        rows={rows.map((ra) => ({
          key: String(ra.id),
          name: ra.metadata.name,
          spec: ra.spec,
        }))}
        isLoading={isLoading}
        error={
          error ? getErrorMessage(error, t("common.errors.unknown")) : undefined
        }
        emptyText={t("role_assignments.group.empty")}
        renderOrgUnit={renderOrgUnit}
        renderTeam={renderTeam}
        data-testid="group-role-assignments-table"
      />
    </ShowPage.Section>
  );
}
