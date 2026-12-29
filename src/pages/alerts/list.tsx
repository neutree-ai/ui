import { Button } from "@/components/ui/button";
import { AlertDetailDrawer } from "@/domains/alert/components/AlertDetailDrawer";
import { AlertEndpointLink } from "@/domains/alert/components/AlertEndpointLink";
import { AlertListFilters } from "@/domains/alert/components/AlertListFilters";
import { useAlertDeepLink } from "@/domains/alert/hooks/use-alert-deep-link";
import { useAlertListFilters } from "@/domains/alert/hooks/use-alert-list-filters";
import {
  alertSeverity,
  alertText,
  alertWorkspaceLabel,
  formatAlertDuration,
} from "@/domains/alert/lib/alert-display";
import {
  ALERTS_QUERY_META,
  DEFAULT_STATE_FILTER,
} from "@/domains/alert/lib/alert-filters";
import { alertStatePhases } from "@/domains/alert/lib/phases";
import type { Alert } from "@/domains/alert/types";
import { AlertSeverityBadge } from "@/foundation/alert/AlertSeverityBadge";
import { alertNameText } from "@/foundation/alert/alert-labels";
import { SUMMARY_POLL_QUERY_OPTIONS } from "@/foundation/lib/constant";
import { useTranslation } from "@/foundation/lib/i18n";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import Timestamp from "@/foundation/role/Timestamp";
import { ListPage } from "@/foundation/scene/ListPage";
import { ResourceTabs } from "@/foundation/scene/ResourceTabs";
import { Table } from "@/foundation/scene/Table";
import { useServerLocales } from "@/foundation/server-locale/use-server-locales";

export const AlertsList = () => {
  const { t } = useTranslation();
  const filters = useAlertListFilters();
  const detail = useAlertDeepLink();
  // Summaries are the server's text: rows and text load as one.
  const serverText = useServerLocales();

  return (
    <ListPage canCreate={false}>
      <ResourceTabs />
      <Table
        enableSorting
        searchField="alertname"
        rowTestId="alert-row"
        rowKey={(alert) => String((alert as Alert).id)}
        loading={serverText.isWaiting}
        emptyText={t(
          filters.state === DEFAULT_STATE_FILTER
            ? "alerts.emptyActive"
            : "alerts.emptyFiltered",
        )}
        errorText={t("alerts.loadFailed")}
        filters={<AlertListFilters filters={filters} />}
        refineCoreProps={{
          meta: ALERTS_QUERY_META,
          // The rules re-evaluate every 15 to 60 seconds.
          queryOptions: SUMMARY_POLL_QUERY_OPTIONS,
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
            const summary = alertText(alert, "summary", t);
            return (
              <div
                className="flex max-w-[420px] flex-col items-start"
                data-testid="alert-name-cell"
                data-fingerprint={alert.fingerprint}
              >
                <Button
                  variant="link"
                  className="h-auto p-0"
                  onClick={() => detail.open(alert)}
                  data-testid="alert-name-link"
                >
                  {alertNameText(alert.alertname, t)}
                </Button>
                {summary && (
                  <span
                    className="max-w-full truncate text-xs text-muted-foreground"
                    data-testid="alert-summary"
                  >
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
            alertWorkspaceLabel((row.original as Alert).workspace, t)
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
      <AlertDetailDrawer alert={detail.alert} onClose={detail.close} />
    </ListPage>
  );
};
