import { type ReactNode, useMemo } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  type MemberRow,
  memberEmail,
  memberNameCell,
  sortMemberRows,
} from "@/domains/organization/lib/organization-display-members";
import type { MemberProfile } from "@/domains/organization/types";
import { Loader } from "@/foundation/components/Loader";
import { useTranslation } from "@/foundation/lib/i18n";
import Timestamp from "@/foundation/role/Timestamp";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import type { ExtraColumn } from "@/foundation/types/extra-column";

type MemberTableProps = {
  rows: MemberRow[];
  isLoading?: boolean;
  error?: string;
  showDepartment?: boolean;
  showSource?: boolean;
  sinceLabel: string;
  extraColumn?: ExtraColumn<MemberRow>;
  /** A trailing cell per row, e.g. a remove button. */
  renderActions?: (row: MemberRow) => ReactNode;
};

export function MemberTable({
  rows,
  isLoading,
  error,
  showDepartment,
  showSource,
  sinceLabel,
  extraColumn,
  renderActions,
}: MemberTableProps) {
  const { t } = useTranslation();
  const sorted = useMemo(() => sortMemberRows(rows), [rows]);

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
      <EmptyState variant="inline" data-testid="members-empty">
        {t("organization.members.empty")}
      </EmptyState>
    );
  }

  return (
    <Table data-testid="members-table">
      <TableHeader>
        <TableRow>
          <TableHead>{t("organization.fields.user")}</TableHead>
          <TableHead>{t("organization.fields.email")}</TableHead>
          {showDepartment && (
            <TableHead>{t("organization.fields.department")}</TableHead>
          )}
          {showSource && (
            <TableHead>{t("organization.fields.source")}</TableHead>
          )}
          <TableHead>{sinceLabel}</TableHead>
          {extraColumn && <TableHead>{extraColumn.header}</TableHead>}
          {renderActions && <TableHead className="w-0" />}
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((row) => (
          <TableRow key={row.key}>
            <TableCell>
              {row.profile ? (
                <MemberName profile={row.profile} />
              ) : (
                <EmptyValue />
              )}
            </TableCell>
            <TableCell>{memberEmail(row.profile) ?? <EmptyValue />}</TableCell>
            {showDepartment && (
              <TableCell>{row.department || <EmptyValue />}</TableCell>
            )}
            {showSource && (
              <TableCell>{row.source || <EmptyValue />}</TableCell>
            )}
            <TableCell>
              <Timestamp timestamp={row.since} relative />
            </TableCell>
            {extraColumn && <TableCell>{extraColumn.render(row)}</TableCell>}
            {renderActions && (
              <TableCell className="text-right">{renderActions(row)}</TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function MemberName({ profile }: { profile: MemberProfile }) {
  const { name, technicalName } = memberNameCell(profile);
  return (
    <div className="flex flex-col">
      <span>{name}</span>
      {technicalName && (
        <span className="text-xs text-muted-foreground">{technicalName}</span>
      )}
    </div>
  );
}
