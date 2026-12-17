import { IdentitySourceEnabledSwitch } from "@/domains/identity-source/components/IdentitySourceEnabledSwitch";
import { IdentitySourceStatus } from "@/domains/identity-source/components/IdentitySourceStatus";
import { IdentitySourceLastSync } from "@/domains/identity-source/components/IdentitySourceSyncResult";
import { identitySourceRowView } from "@/domains/identity-source/lib/identity-source-display-show";
import type { IdentitySource } from "@/domains/identity-source/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { ListPage } from "@/foundation/scene/ListPage";
import { useMetadataColumns } from "@/foundation/scene/metadata-columns";
import { defaultSorters, Table } from "@/foundation/scene/Table";
import { EmptyValue } from "@/foundation/type/EmptyValue";

export const IdentitySourcesList = () => {
  const { t } = useTranslation();
  const metadataColumns = useMetadataColumns();

  return (
    <ListPage>
      <Table
        enableSorting
        enableFilters
        searchField="metadata->>name"
        refineCoreProps={{
          sorters: defaultSorters,
          // The controller rewrites status after each connection test.
          queryOptions: { refetchInterval: 10_000 },
        }}
      >
        {metadataColumns.name}
        <Table.Column
          header={t("identity_sources.fields.displayName")}
          accessorKey="metadata.display_name"
          id="display_name"
          enableHiding
          cell={({ row }) =>
            identitySourceRowView(row.original as IdentitySource, t).displayName
          }
        />
        <Table.Column
          header={t("common.fields.type")}
          accessorKey="spec.type"
          id="type"
          enableHiding
          cell={({ row }) =>
            identitySourceRowView(row.original as IdentitySource, t).type ?? (
              <EmptyValue />
            )
          }
        />
        <Table.Column
          header={t("identity_sources.fields.enabled")}
          accessorKey="spec.enabled"
          id="enabled"
          enableHiding
          cell={({ row }) => (
            <IdentitySourceEnabledSwitch
              record={row.original as IdentitySource}
            />
          )}
        />
        <Table.Column
          header={t("common.fields.status")}
          accessorKey="status"
          id="status"
          enableHiding
          cell={({ row }) => (
            <IdentitySourceStatus
              status={(row.original as IdentitySource).status}
            />
          )}
        />
        <Table.Column
          header={t("identity_sources.fields.lastSync")}
          accessorKey="status.last_sync"
          id="last_sync"
          enableHiding
          cell={({ row }) => (
            <IdentitySourceLastSync record={row.original as IdentitySource} />
          )}
        />
        {metadataColumns.creation_timestamp}
        {metadataColumns.action}
      </Table>
    </ListPage>
  );
};
