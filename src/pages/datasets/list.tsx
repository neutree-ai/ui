import { Trash2 } from "lucide-react";
import {
  DatasetCancelAction,
  DatasetCancelProvider,
  useDatasetDeleteConfirmation,
} from "@/domains/dataset/components/DatasetActions";
import { DatasetName } from "@/domains/dataset/components/DatasetName";
import { DatasetSource } from "@/domains/dataset/components/DatasetSource";
import { SharedPrefix } from "@/domains/dataset/components/SharedPrefix";
import { TokenCount } from "@/domains/dataset/components/TokenCount";
import {
  DATASET_SEARCH_FIELDS,
  datasetSorters,
  isBuiltinDataset,
  shownStatus,
} from "@/domains/dataset/lib/dataset";
import { datasetPhases } from "@/domains/dataset/lib/phases";
import type { Dataset } from "@/domains/dataset/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { ListPage } from "@/foundation/scene/ListPage";
import { useMetadataColumns } from "@/foundation/scene/metadata-columns";
import { Table } from "@/foundation/scene/Table";
import { FieldValue } from "@/foundation/type/FieldValue";

export const DatasetsList = () => {
  const { t } = useTranslation();
  const metadataColumns = useMetadataColumns();
  const deleteConfirmation = useDatasetDeleteConfirmation();

  return (
    <DatasetCancelProvider>
      <ListPage>
        <Table
          enableSorting
          enableFilters
          searchField={DATASET_SEARCH_FIELDS}
          refineCoreProps={{ sorters: { initial: datasetSorters } }}
        >
          <Table.Column
            header={t("common.fields.name")}
            accessorKey="metadata"
            id="metadata->name"
            enableSorting
            cell={({ row }) => (
              <DatasetName metadata={(row.original as Dataset).metadata} />
            )}
          />
          {metadataColumns.workspace}
          <Table.Column
            header={t("common.fields.status")}
            accessorKey="status"
            id="status"
            enableHiding
            cell={({ row }) => (
              <PhaseStatus
                status={shownStatus(row.original as Dataset)}
                phases={datasetPhases}
              />
            )}
          />
          <Table.Column
            header={t("datasets.fields.source")}
            accessorKey="spec"
            id="source"
            enableHiding
            cell={({ row }) => (
              <div className="max-w-56">
                <DatasetSource dataset={row.original as Dataset} />
              </div>
            )}
          />
          <Table.Column
            header={t("datasets.fields.requests")}
            accessorKey="status"
            id="requests"
            enableHiding
            cell={({ row }) => (
              <FieldValue
                value={(row.original as Dataset).status?.summary?.requests}
              />
            )}
          />
          <Table.Column
            header={t("datasets.fields.inputP50")}
            accessorKey="status"
            id="input"
            enableHiding
            cell={({ row }) => (
              <TokenCount
                value={
                  (row.original as Dataset).status?.summary?.input_tokens.p50
                }
              />
            )}
          />
          <Table.Column
            header={t("datasets.fields.outputP50")}
            accessorKey="status"
            id="output"
            enableHiding
            cell={({ row }) => (
              <TokenCount
                value={
                  (row.original as Dataset).status?.summary?.output_tokens.p50
                }
              />
            )}
          />
          <Table.Column
            header={t("datasets.fields.sharedPrefix")}
            accessorKey="status"
            id="sharedPrefix"
            enableHiding
            cell={({ row }) => (
              <SharedPrefix
                summary={(row.original as Dataset).status?.summary}
              />
            )}
          />
          {metadataColumns.creation_timestamp}
          <Table.Column
            accessorKey="id"
            id="actions"
            cell={({ row }) => {
              const dataset = row.original as Dataset;
              if (isBuiltinDataset(dataset)) return null;
              return (
                <Table.Actions>
                  <DatasetCancelAction dataset={dataset} />
                  <Table.DeleteAction
                    title={t("buttons.delete")}
                    row={dataset}
                    resource="datasets"
                    icon={<Trash2 size={16} />}
                    confirmation={deleteConfirmation}
                  />
                </Table.Actions>
              );
            }}
          />
        </Table>
      </ListPage>
    </DatasetCancelProvider>
  );
};
