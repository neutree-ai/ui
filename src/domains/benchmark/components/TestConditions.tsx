import type { ReactNode } from "react";
import { useTranslation } from "@/foundation/lib/i18n";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { Disclosure } from "@/foundation/scene/Disclosure";
import { ShowButton } from "@/foundation/scene/ShowButton";
import { useSnapshotDataset } from "../hooks/use-snapshot-dataset";
import { datasetLabel } from "../lib/benchmark";
import {
  loadFields,
  snapshotDatasetFields,
  targetFields,
} from "../lib/detail-fields";
import type { Benchmark, DatasetSnapshot } from "../types";

/** What was measured and how, as it was when the benchmark started. */
export function TestConditions({ benchmark }: { benchmark: Benchmark }) {
  const { t } = useTranslation();
  const { target, dataset } = benchmark.status ?? {};

  return (
    <Disclosure
      title={t("benchmarks.sections.conditions")}
      summary={t("benchmarks.conditions.summary")}
      contentClassName="space-y-6 bg-card"
      className="bg-card"
    >
      {target && (
        <Group title={t("benchmarks.fields.endpoint")}>
          <DetailFields fields={targetFields} record={target} />
        </Group>
      )}
      {dataset && (
        <Group title={t("benchmarks.fields.dataset")}>
          <DatasetOpener benchmark={benchmark} snapshot={dataset} />
          <DetailFields fields={snapshotDatasetFields} record={dataset} />
        </Group>
      )}
      <Group title={t("benchmarks.conditions.load")}>
        <DetailFields fields={loadFields} record={benchmark.spec} />
      </Group>
    </Disclosure>
  );
}

/** The name, as a link while the same contents still exist. */
const DatasetOpener = ({
  benchmark,
  snapshot,
}: {
  benchmark: Benchmark;
  snapshot: DatasetSnapshot;
}) => {
  const { t } = useTranslation();
  const available = useSnapshotDataset(benchmark);
  const name = datasetLabel(benchmark);

  return (
    <div className="mb-4 text-sm leading-6">
      {available ? (
        <ShowButton
          resource="datasets"
          recordItemId={snapshot.name}
          meta={{ workspace: benchmark.metadata.workspace }}
          variant="link"
          className="h-auto p-0"
        >
          {name}
        </ShowButton>
      ) : (
        <span className="font-medium">{name}</span>
      )}
      {available === false && (
        <p className="text-muted-foreground">
          {t("benchmarks.conditions.datasetGone")}
        </p>
      )}
    </div>
  );
};

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h3 className="mb-3 text-sm font-semibold leading-5">{title}</h3>
    {children}
  </section>
);
