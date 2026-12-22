import { Trash2 } from "lucide-react";
import {
  BenchmarkCancelAction,
  BenchmarkCancelProvider,
  useBenchmarkDeleteConfirmation,
} from "@/domains/benchmark/components/BenchmarkActions";
import { BenchmarkStatus } from "@/domains/benchmark/components/BenchmarkStatus";
import { EndpointLink } from "@/domains/benchmark/components/EndpointLink";
import { Figure } from "@/domains/benchmark/components/Figure";
import { useBenchmarkFormat } from "@/domains/benchmark/hooks/use-benchmark-format";
import {
  benchmarkSorters,
  concurrencies,
  datasetLabel,
  levelsOf,
} from "@/domains/benchmark/lib/benchmark";
import { topSpeed } from "@/domains/benchmark/lib/levels";
import type { Benchmark } from "@/domains/benchmark/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { ListPage } from "@/foundation/scene/ListPage";
import { useMetadataColumns } from "@/foundation/scene/metadata-columns";
import { Table } from "@/foundation/scene/Table";

export const BenchmarksList = () => {
  const { t } = useTranslation();
  const format = useBenchmarkFormat();
  const metadataColumns = useMetadataColumns();
  const deleteConfirmation = useBenchmarkDeleteConfirmation();

  return (
    <BenchmarkCancelProvider>
      <ListPage>
        <Table
          enableSorting
          enableFilters
          searchField="metadata->>name"
          refineCoreProps={{ sorters: { initial: benchmarkSorters } }}
          emptyText={t("benchmarks.empty")}
        >
          {metadataColumns.name}
          {metadataColumns.workspace}
          <Table.Column
            header={t("common.fields.status")}
            accessorKey="status"
            id="status"
            enableHiding
            cell={({ row }) => (
              <BenchmarkStatus benchmark={row.original as Benchmark} />
            )}
          />
          <Table.Column
            header={t("benchmarks.fields.endpoint")}
            accessorKey="spec"
            id="endpoint"
            enableHiding
            cell={({ row }) => (
              <EndpointLink benchmark={row.original as Benchmark} />
            )}
          />
          <Table.Column
            header={t("benchmarks.fields.dataset")}
            accessorKey="spec"
            id="dataset"
            enableHiding
            cell={({ row }) => datasetLabel(row.original as Benchmark)}
          />
          <Table.Column
            header={t("benchmarks.fields.concurrency")}
            accessorKey="spec"
            id="concurrency"
            enableHiding
            cell={({ row }) => (
              <span className="tabular-nums">
                {concurrencies(row.original as Benchmark)}
              </span>
            )}
          />
          <Table.Column
            header={t("benchmarks.fields.topSpeed")}
            accessorKey="status"
            id="topSpeed"
            enableHiding
            cell={({ row }) => (
              <span className="tabular-nums">
                <Figure
                  value={topSpeed(levelsOf(row.original as Benchmark))}
                  format={(value) =>
                    t("benchmarks.values.speed", { value: format.speed(value) })
                  }
                />
              </span>
            )}
          />
          {metadataColumns.creation_timestamp}
          <Table.Column
            accessorKey="id"
            id="actions"
            cell={({ row }) => {
              const benchmark = row.original as Benchmark;
              return (
                <Table.Actions>
                  <BenchmarkCancelAction benchmark={benchmark} />
                  <Table.DeleteAction
                    title={t("buttons.delete")}
                    row={benchmark}
                    resource="benchmarks"
                    icon={<Trash2 size={16} />}
                    confirmation={deleteConfirmation}
                  />
                </Table.Actions>
              );
            }}
          />
        </Table>
      </ListPage>
    </BenchmarkCancelProvider>
  );
};
