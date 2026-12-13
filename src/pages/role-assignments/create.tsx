import { useNavigate, useSearchParams } from "react-router-dom";
import { OrgUnitField } from "@/domains/organization/components/OrgUnitField";
import { TeamField } from "@/domains/organization/components/TeamField";
import { teamViewPath } from "@/domains/organization/lib/organization-view";
import { useRoleAssignmentForm } from "@/domains/role-assignment/hooks/use-role-assignment-form";
import { teamPolicyTeam } from "@/domains/role-assignment/lib/team-policy";
import { ResourceForm } from "@/foundation/scene/ResourceForm";

export const RoleAssignmentsCreate = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const team = teamPolicyTeam(params);
  const { form, metadataFields, specFields } = useRoleAssignmentForm({
    action: "create",
    orgUnitField: <OrgUnitField />,
    teamField: <TeamField />,
    fromTeam: team,
    // A policy started from a Team returns to that Team.
    onCreated: team ? () => navigate(teamViewPath(team)) : undefined,
  });

  return (
    <ResourceForm {...form}>
      {metadataFields}
      {specFields}
    </ResourceForm>
  );
};
