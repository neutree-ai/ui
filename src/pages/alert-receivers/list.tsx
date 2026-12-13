import { alertReceiverRowView } from "@/domains/alert-receiver/lib/detail-fields";
import { alertReceiverPhases } from "@/domains/alert-receiver/lib/phases";
import type { AlertReceiver } from "@/domains/alert-receiver/types";
import { useHasPermission } from "@/foundation/hooks/use-has-permission";
import { useTranslation } from "@/foundation/lib/i18n";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { ListPage } from "@/foundation/scene/ListPage";
import { useMetadataColumns } from "@/foundation/scene/metadata-columns";
import { defaultSorters, Table } from "@/foundation/scene/Table";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { FieldValue } from "@/foundation/type/FieldValue";

export const AlertReceiversList = () => {
  const { t } = useTranslation();
  const metadataColumns = useMetadataColumns();
  const { allowed: canCreate } = useHasPermission("alert_receiver:create");

  return (
    <ListPage
      canCreate={canCreate === true}
      hint={t("alert_receivers.hint")}
      createButtonProps={{ children: t("alert_receivers.buttons.add") }}
    >
      <Table
        enableSorting
        enableFilters
        searchField="metadata->>name"
        emptyText={t("alert_receivers.empty")}
        refineCoreProps={{ sorters: defaultSorters }}
      >
        {metadataColumns.name}
        <Table.Column
          header={t("alert_receivers.fields.displayName")}
          accessorKey="metadata.display_name"
          id="display_name"
          enableHiding
          cell={({ row }) =>
            alertReceiverRowView(row.original as AlertReceiver, t)
              .displayName || <EmptyValue />
          }
        />
        <Table.Column
          header={t("alert_receivers.fields.scope")}
          accessorKey="metadata.workspace"
          id="workspace"
          enableHiding
          cell={({ row }) =>
            alertReceiverRowView(row.original as AlertReceiver, t).scope
          }
        />
        <Table.Column
          header={t("alert_receivers.fields.url")}
          accessorKey="spec.webhook.url"
          id="url"
          enableHiding
          cell={({ row }) => (
            <span className="break-all">
              {alertReceiverRowView(row.original as AlertReceiver, t).url}
            </span>
          )}
        />
        <Table.Column
          header={t("alert_receivers.fields.matchLabels")}
          accessorKey="spec.match_labels"
          id="match_labels"
          enableHiding
          cell={({ row }) => {
            const { matchLabels } = alertReceiverRowView(
              row.original as AlertReceiver,
              t,
            );
            return Object.keys(matchLabels).length ? (
              <FieldValue value={matchLabels} />
            ) : (
              t("alert_receivers.values.matchAll")
            );
          }}
        />
        <Table.Column
          header={t("alert_receivers.fields.enabled")}
          accessorKey="spec.enabled"
          id="enabled"
          enableHiding
          cell={({ row }) => (
            <FieldValue
              value={
                alertReceiverRowView(row.original as AlertReceiver, t).enabled
              }
            />
          )}
        />
        <Table.Column
          header={t("common.fields.status")}
          accessorKey="status"
          id="status"
          enableHiding
          cell={({ row }) => (
            <PhaseStatus
              status={(row.original as AlertReceiver).status}
              phases={alertReceiverPhases}
            />
          )}
        />
        {metadataColumns.creation_timestamp}
        {metadataColumns.action}
      </Table>
    </ListPage>
  );
};
