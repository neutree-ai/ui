import type { CrudFilter } from "@refinedev/core";
import { X } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { AlertDetailDrawer } from "@/domains/alert/components/AlertDetailDrawer";
import { AlertDuration } from "@/domains/alert/components/AlertDuration";
import { AlertEndpointLink } from "@/domains/alert/components/AlertEndpointLink";
import { AlertStateBadge } from "@/domains/alert/components/AlertStateBadge";
import {
  ALERTS_QUERY_META,
  alertHeadline,
  ENDPOINT_QUERY_PARAM,
  endpointCrudFilter,
  STATE_FILTERS,
  type StateFilter,
  stateCrudFilter,
  toStateFilter,
  workspaceCrudFilter,
} from "@/domains/alert/lib/alert-display";
import { alertWorkspaceLabel } from "@/domains/alert/lib/detail-fields";
import type { Alert } from "@/domains/alert/types";
import {
  isValidWorkspace,
  useWorkspace,
} from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import Timestamp from "@/foundation/role/Timestamp";
import { ListPage } from "@/foundation/scene/ListPage";
import { Table } from "@/foundation/scene/Table";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";

const STATE_QUERY_PARAM = "state";

export const AlertsList = () => {
  const { t } = useTranslation();
  const { current } = useWorkspace();
  const workspace = isValidWorkspace(current) ? current : undefined;
  const [searchParams, setSearchParams] = useSearchParams();
  const state = toStateFilter(searchParams.get(STATE_QUERY_PARAM));
  const endpoint = searchParams.get(ENDPOINT_QUERY_PARAM) || undefined;
  const [selected, setSelected] = useState<Alert | null>(null);

  const setParam = (name: string, value: string | undefined) =>
    setSearchParams(
      (params) => {
        if (value) params.set(name, value);
        else params.delete(name);
        return params;
      },
      { replace: true },
    );

  const permanent: CrudFilter[] = [
    stateCrudFilter(state),
    workspaceCrudFilter(workspace),
    endpointCrudFilter(endpoint),
  ].filter((filter) => filter !== undefined);

  return (
    <ListPage canCreate={false} hint={t("alerts.hint")}>
      <Table
        // The filters are fixed per mount; a new choice starts a fresh table.
        key={`${state}/${workspace ?? ""}/${endpoint ?? ""}`}
        enableSorting
        searchField="alertname"
        emptyText={
          state === "active"
            ? t("alerts.emptyActive")
            : t("alerts.emptyFiltered")
        }
        filters={
          <>
            <SegmentedControl<StateFilter>
              ariaLabel={t("alerts.fields.state")}
              size="sm"
              value={state}
              items={STATE_FILTERS.map((value) => ({
                value,
                label: t(`alerts.filters.${value}`),
              }))}
              onValueChange={(value) =>
                setParam(
                  STATE_QUERY_PARAM,
                  value === "active" ? undefined : value,
                )
              }
            />
            {endpoint && (
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => setParam(ENDPOINT_QUERY_PARAM, undefined)}
                aria-label={t("alerts.filters.clearEndpoint")}
              >
                {t("alerts.filters.endpoint", { endpoint })}
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </>
        }
        refineCoreProps={{
          meta: ALERTS_QUERY_META,
          filters: { permanent },
          sorters: { initial: [{ field: "starts_at", order: "desc" }] },
        }}
      >
        <Table.Column
          header={t("alerts.fields.state")}
          accessorKey="state"
          id="state"
          cell={({ row }) => (
            <AlertStateBadge state={(row.original as Alert).state} />
          )}
        />
        <Table.Column
          header={t("alerts.fields.alertname")}
          accessorKey="alertname"
          id="alertname"
          enableSorting
          cell={({ row }) => {
            const alert = row.original as Alert;
            const { title, summary } = alertHeadline(alert);
            return (
              <div className="flex max-w-[420px] flex-col items-start">
                <Button
                  variant="link"
                  className="h-auto p-0"
                  onClick={() => setSelected(alert)}
                >
                  {title}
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
          cell={({ row }) =>
            alertHeadline(row.original as Alert).severity || <EmptyValue />
          }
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
          cell={({ row }) => alertWorkspaceLabel(row.original as Alert, t)}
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
          cell={({ row }) => <AlertDuration alert={row.original as Alert} />}
        />
      </Table>
      <AlertDetailDrawer alert={selected} onClose={() => setSelected(null)} />
    </ListPage>
  );
};
