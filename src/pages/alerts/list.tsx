import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AlertDetailDrawer } from "@/domains/alert/components/AlertDetailDrawer";
import { AlertEndpointLink } from "@/domains/alert/components/AlertEndpointLink";
import { AlertListFilters } from "@/domains/alert/components/AlertListFilters";
import { AlertSeverityBadge } from "@/domains/alert/components/AlertSeverityBadge";
import { useAlertListFilters } from "@/domains/alert/hooks/use-alert-list-filters";
import {
  ALERTS_QUERY_META,
  alertSeverity,
  alertStatePhases,
  alertSummary,
  DEFAULT_STATE_FILTER,
  formatAlertDuration,
} from "@/domains/alert/lib/alert-display";
import type { Alert } from "@/domains/alert/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import Timestamp from "@/foundation/role/Timestamp";
import { workspaceLabel } from "@/foundation/role/workspace-label";
import { ListPage } from "@/foundation/scene/ListPage";
import { Table } from "@/foundation/scene/Table";
import { FieldValue } from "@/foundation/type/FieldValue";

export const AlertsList = () => {
  const { t } = useTranslation();
  const filters = useAlertListFilters();
  const [selected, setSelected] = useState<Alert | null>(null);

  return (
    <ListPage canCreate={false} hint={t("alerts.hint")}>
      <Table
        // Refine keeps the first permanent filters in its state; a new choice
        // starts a fresh table.
        key={JSON.stringify(filters.permanent)}
        enableSorting
        searchField="alertname"
        emptyText={t(
          filters.state === DEFAULT_STATE_FILTER
            ? "alerts.emptyActive"
            : "alerts.emptyFiltered",
        )}
        filters={<AlertListFilters filters={filters} />}
        refineCoreProps={{
          meta: ALERTS_QUERY_META,
          filters: { permanent: filters.permanent },
          sorters: { initial: [{ field: "starts_at", order: "desc" }] },
        }}
      >
        <Table.Column
          header={t("alerts.fields.state")}
          accessorKey="state"
          id="state"
          cell={({ row }) => (
            <PhaseStatus
              status={{ phase: (row.original as Alert).state }}
              phases={alertStatePhases}
            />
          )}
        />
        <Table.Column
          header={t("alerts.fields.alertname")}
          accessorKey="alertname"
          id="alertname"
          enableSorting
          cell={({ row }) => {
            const alert = row.original as Alert;
            const summary = alertSummary(alert);
            return (
              <div className="flex max-w-[420px] flex-col items-start">
                <Button
                  variant="link"
                  className="h-auto p-0"
                  onClick={() => setSelected(alert)}
                >
                  <FieldValue value={alert.alertname} />
                </Button>
                {summary && (
                  <span className="max-w-full truncate text-xs text-muted-foreground">
                    {summary}
                  </span>
                )}
              </div>
            );
          }}
        />
        <Table.Column
          header={t("alerts.fields.severity")}
          accessorKey="labels"
          id="severity"
          enableHiding
          cell={({ row }) => (
            <AlertSeverityBadge
              severity={alertSeverity(row.original as Alert)}
            />
          )}
        />
        <Table.Column
          header={t("alerts.fields.endpoint")}
          accessorKey="labels"
          id="endpoint"
          enableHiding
          cell={({ row }) => (
            <AlertEndpointLink alert={row.original as Alert} />
          )}
        />
        <Table.Column
          header={t("common.fields.workspace")}
          accessorKey="workspace"
          id="workspace"
          enableHiding
          cell={({ row }) =>
            workspaceLabel((row.original as Alert).workspace, t)
          }
        />
        <Table.Column
          header={t("alerts.fields.startsAt")}
          accessorKey="starts_at"
          id="starts_at"
          enableSorting
          enableHiding
          cell={({ row }) => (
            <Timestamp timestamp={(row.original as Alert).starts_at} relative />
          )}
        />
        <Table.Column
          header={t("alerts.fields.duration")}
          accessorKey="ends_at"
          id="duration"
          enableHiding
          cell={({ row }) => formatAlertDuration(row.original as Alert, t)}
        />
      </Table>
      <AlertDetailDrawer alert={selected} onClose={() => setSelected(null)} />
    </ListPage>
  );
};
