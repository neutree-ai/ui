import {
  alertReceiverWorkspaceText,
  isAlertReceiverEnabled,
} from "@/domains/alert-receiver/lib/alert-receiver";
import { alertReceiverMatchLabels } from "@/domains/alert-receiver/lib/detail-fields";
import { alertReceiverPhases } from "@/domains/alert-receiver/lib/phases";
import type { AlertReceiver } from "@/domains/alert-receiver/types";
import { useHasGlobalPermission } from "@/foundation/hooks/use-has-permission";
import { useTranslation } from "@/foundation/lib/i18n";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { ListPage } from "@/foundation/scene/ListPage";
import { useMetadataColumns } from "@/foundation/scene/metadata-columns";
import { ResourceTabs } from "@/foundation/scene/ResourceTabs";
import { defaultSorters, Table } from "@/foundation/scene/Table";
import { FieldValue } from "@/foundation/type/FieldValue";
import type { BaseStatus } from "@/foundation/types/basic-types";

export const AlertReceiversList = () => {
  const { t } = useTranslation();
  const metadataColumns = useMetadataColumns();
  // Receivers are global, so only a global grant lets the user add one.
  const { allowed: canCreate } = useHasGlobalPermission(
    "alert_receiver:create",
  );

  return (
    <ListPage
      canCreate={canCreate === true}
      createButtonProps={{
        children: t("alert_receivers.buttons.add"),
        // A data attribute is not part of ButtonProps' declared keys.
        ...{ "data-testid": "alert-receiver-create" },
      }}
    >
      <ResourceTabs />
      <Table
        enableSorting
        enableFilters
        searchField="metadata->>name"
        rowTestId="alert-receiver-row"
        emptyText={t("alert_receivers.empty")}
        refineCoreProps={{ sorters: defaultSorters }}
      >
        {metadataColumns.name}
        <Table.Column
          header={t("alert_receivers.fields.displayName")}
          accessorKey="metadata.display_name"
          id="display_name"
          enableHiding
          cell={({ getValue }) => <FieldValue value={getValue()} />}
        />
        <Table.Column
          header={t("common.fields.workspace")}
          accessorKey="spec.match_labels"
          id="workspace"
          enableHiding
          cell={({ row }) =>
            alertReceiverWorkspaceText((row.original as AlertReceiver).spec, t)
          }
        />
        <Table.Column
          header={t("alert_receivers.fields.url")}
          accessorKey="spec.webhook.url"
          id="url"
          enableHiding
          cell={({ getValue }) => <FieldValue value={getValue()} />}
        />
        <Table.Column
          header={t("alert_receivers.fields.matchLabels")}
          accessorKey="spec.match_labels"
          id="match_labels"
          enableHiding
          cell={({ row }) => (
            <FieldValue
              value={alertReceiverMatchLabels(row.original as AlertReceiver, t)}
            />
          )}
        />
        <Table.Column
          header={t("alert_receivers.fields.enabled")}
          accessorKey="spec.enabled"
          id="enabled"
          enableHiding
          cell={({ row }) => (
            <FieldValue
              value={isAlertReceiverEnabled(
                (row.original as AlertReceiver).spec,
              )}
            />
          )}
        />
        <Table.Column
          header={t("common.fields.status")}
          accessorKey="status"
          id="status"
          enableHiding
          cell={({ getValue }) => (
            <PhaseStatus
              status={getValue() as unknown as BaseStatus}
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
