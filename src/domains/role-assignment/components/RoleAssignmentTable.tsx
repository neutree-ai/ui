import type { ReactNode } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RoleAssignmentScopeLabel } from "@/domains/role-assignment/components/RoleAssignmentScopeLabel";
import type { GroupRenderers } from "@/domains/role-assignment/components/RoleAssignmentSubjectLabel";
import { RoleLink } from "@/domains/role-assignment/components/RoleLink";
import type { RoleAssignmentSpec } from "@/domains/role-assignment/types";
import { Loader } from "@/foundation/components/Loader";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ShowButton } from "@/foundation/scene/ShowButton";

type RoleAssignmentRow = {
  key: string;
  name: string;
  spec: RoleAssignmentSpec;
  /** Shown in an extra column when `sourceHeader` is set. */
  source?: ReactNode;
};

/**
 * A compact, unpaged list of role assignments for a detail panel. The group
 * renderers are required: a Team or department shown by its name alone is
 * the raw identifier.
 */
export function RoleAssignmentTable({
  rows,
  isLoading,
  error,
  emptyText,
  sourceHeader,
  renderOrgUnit,
  renderTeam,
  "data-testid": testId,
}: {
  rows: RoleAssignmentRow[];
  isLoading?: boolean;
  error?: string;
  emptyText: string;
  sourceHeader?: string;
  "data-testid"?: string;
} & Required<GroupRenderers>) {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <div className="flex justify-center py-6">
        <Loader className="w-10 text-muted-foreground" />
      </div>
    );
  }
  if (error) {
    return (
      <EmptyState variant="inline" className="text-destructive">
        {error}
      </EmptyState>
    );
  }
  if (!rows.length) {
    return (
      <EmptyState variant="inline" data-testid={testId && `${testId}-empty`}>
        {emptyText}
      </EmptyState>
    );
  }

  return (
    <Table data-testid={testId}>
      <TableHeader>
        <TableRow>
          <TableHead>{t("common.fields.name")}</TableHead>
          <TableHead>{t("common.fields.role")}</TableHead>
          <TableHead>{t("role_assignments.fields.scope")}</TableHead>
          {sourceHeader && <TableHead>{sourceHeader}</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.key}>
            <TableCell>
              <ShowButton
                recordItemId={row.name}
                meta={{}}
                variant="link"
                resource="role_assignments"
              >
                {row.name}
              </ShowButton>
            </TableCell>
            <TableCell>
              <RoleLink name={row.spec.role} />
            </TableCell>
            <TableCell>
              <RoleAssignmentScopeLabel
                spec={row.spec}
                renderOrgUnit={renderOrgUnit}
                renderTeam={renderTeam}
              />
            </TableCell>
            {sourceHeader && <TableCell>{row.source}</TableCell>}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
