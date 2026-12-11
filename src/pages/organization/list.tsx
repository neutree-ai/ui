import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GroupModelAccess } from "@/domains/group-policy/components/GroupModelAccess";
import { useSubjectQuotaColumn } from "@/domains/group-policy/hooks/use-subject-quota-column";
import type { PolicySubject } from "@/domains/group-policy/types";
import { DepartmentsPanel } from "@/domains/organization/components/DepartmentsPanel";
import { OrgUnitLabel } from "@/domains/organization/components/OrgUnitField";
import { TeamLabel } from "@/domains/organization/components/TeamField";
import { TeamsPanel } from "@/domains/organization/components/TeamsPanel";
import { useOrganizationView } from "@/domains/organization/hooks/use-organization-view";
import {
  type MemberRow,
  memberRowLabel,
} from "@/domains/organization/lib/organization-display-members";
import { GroupRoleAssignments } from "@/domains/role-assignment/components/GroupRoleAssignments";
import { useHasPermission } from "@/foundation/hooks/use-has-permission";
import { useTranslation } from "@/foundation/lib/i18n";
import { ListPage } from "@/foundation/scene/ListPage";
import type { LabeledScope } from "@/foundation/types/group-scope";
import { TeamDetailTabs } from "@/pages/organization/team-detail-tabs";
import { useTeamDeleteCheck } from "@/pages/organization/use-team-delete-check";

const renderOrgUnit = (name: string) => <OrgUnitLabel name={name} />;
const renderTeam = (name: string) => <TeamLabel name={name} />;

const memberSubject = (row: MemberRow): PolicySubject => ({
  kind: "User",
  id: row.key,
  label: memberRowLabel(row),
});

// Each member's limits set in the selected Team or department.
const useMemberLimits = (scope: LabeledScope | undefined) =>
  useSubjectQuotaColumn(scope, memberSubject);

/**
 * Departments and teams synced from identity sources, which sync owns, and
 * teams created in Neutree, managed in the Teams tab.
 */
export const OrganizationList = () => {
  const { t } = useTranslation();
  // team:read on a Team (team admins) reads that Team; departments need
  // org_unit:read in some scope.
  const { allowed: canReadTeams } = useHasPermission("team:read");
  const { allowed: canReadDepartments } = useHasPermission("org_unit:read");
  const [view, updateView] = useOrganizationView();
  const tab =
    canReadTeams === true &&
    (view.tab === "teams" || canReadDepartments === false)
      ? "teams"
      : "departments";

  return (
    <ListPage canCreate={false} hint={t("organization.readOnlyHint")}>
      {/* Tabs stay mounted while team:read is checked, so the departments
          panel keeps its state when the Teams tab appears. */}
      <Tabs
        value={tab}
        onValueChange={(next) =>
          updateView({ tab: next === "teams" ? "teams" : "departments" })
        }
      >
        {canReadTeams && (
          <TabsList className="mb-3">
            {canReadDepartments !== false && (
              <TabsTrigger value="departments">
                {t("organization.departments.title")}
              </TabsTrigger>
            )}
            <TabsTrigger value="teams" data-testid="organization-teams-tab">
              {t("organization.teams.title")}
            </TabsTrigger>
          </TabsList>
        )}
        <TabsContent value="departments" className="mt-0">
          <DepartmentsPanel
            useMemberColumn={useMemberLimits}
            renderRoleAssignments={(name, label) => (
              <>
                <GroupRoleAssignments
                  kind="OrgUnit"
                  name={name}
                  renderOrgUnit={renderOrgUnit}
                  renderTeam={renderTeam}
                />
                <GroupModelAccess kind="OrgUnit" name={name} label={label} />
              </>
            )}
          />
        </TabsContent>
        {canReadTeams && (
          <TabsContent value="teams" className="mt-0">
            <TeamsPanel
              useDeleteCheck={useTeamDeleteCheck}
              useMemberColumn={useMemberLimits}
              renderTeamDetail={(team, members) => (
                <TeamDetailTabs team={team} members={members} />
              )}
              renderRoleAssignments={(name, label) => (
                <>
                  <GroupRoleAssignments
                    kind="Team"
                    name={name}
                    renderOrgUnit={renderOrgUnit}
                    renderTeam={renderTeam}
                  />
                  <GroupModelAccess kind="Team" name={name} label={label} />
                </>
              )}
            />
          </TabsContent>
        )}
      </Tabs>
    </ListPage>
  );
};
