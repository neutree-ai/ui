import {
  type GroupRenderers,
  SubjectKindIcon,
} from "@/domains/role-assignment/components/RoleAssignmentSubjectLabel";
import { RoleAssignmentTable } from "@/domains/role-assignment/components/RoleAssignmentTable";
import { useUserEffectiveRoleAssignments } from "@/domains/role-assignment/hooks/use-role-assignments";
import { effectiveSourceOf } from "@/domains/role-assignment/lib/role-assignment-display";
import type { EffectiveRoleAssignment } from "@/domains/role-assignment/types";
import { useHasPermission } from "@/foundation/hooks/use-has-permission";
import { useTranslation } from "@/foundation/lib/i18n";
import { getErrorMessage } from "@/foundation/scene/error-message";
import { ShowPage } from "@/foundation/scene/ShowPage";

/**
 * Every role assignment that applies to the user, with where it comes from:
 * the user's own, a Team, or a department on the user's path. Hidden when the
 * server refuses (no role_assignment:read on the user).
 */
export function UserEffectiveRoleAssignments({
  userId,
  renderTeam = (name) => name,
  renderOrgUnit = (name) => name,
}: { userId: string } & GroupRenderers) {
  const { t } = useTranslation();
  const { allowed } = useHasPermission("role_assignment:read");
  const { rows, isLoading, denied, error } = useUserEffectiveRoleAssignments(
    userId,
    allowed === true,
  );

  if (allowed !== true || denied) return null;

  const source = (row: EffectiveRoleAssignment) => {
    const { kind, name } = effectiveSourceOf(row);
    return (
      <span
        className="inline-flex items-center gap-1.5"
        data-testid={`effective-source-${row.id}`}
      >
        <SubjectKindIcon kind={kind} />
        {kind === "User"
          ? t("role_assignments.effective.direct")
          : kind === "Team"
            ? renderTeam(name)
            : renderOrgUnit(name)}
      </span>
    );
  };

  return (
    <ShowPage.Section
      title={t("user_profiles.sections.effectiveRoles")}
      hint={t("role_assignments.effective.hint")}
      data-testid="user-effective-roles-card"
    >
      <RoleAssignmentTable
        rows={rows.map((row) => ({
          key: String(row.id),
          name: row.name,
          spec: row.spec,
          source: source(row),
        }))}
        isLoading={isLoading}
        error={
          error ? getErrorMessage(error, t("common.errors.unknown")) : undefined
        }
        emptyText={t("role_assignments.effective.empty")}
        sourceHeader={t("role_assignments.effective.source")}
        renderOrgUnit={renderOrgUnit}
        renderTeam={renderTeam}
        data-testid="user-effective-roles"
      />
    </ShowPage.Section>
  );
}
