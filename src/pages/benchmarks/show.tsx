import { useShow } from "@refinedev/core";
import {
  BenchmarkCancelAction,
  BenchmarkCancelProvider,
  useBenchmarkDeleteConfirmation,
} from "@/domains/benchmark/components/BenchmarkActions";
import { BenchmarkEnded } from "@/domains/benchmark/components/BenchmarkEnded";
import { BenchmarkProgress } from "@/domains/benchmark/components/BenchmarkProgress";
import { BenchmarkResults } from "@/domains/benchmark/components/BenchmarkResults";
import { BenchmarkStatus } from "@/domains/benchmark/components/BenchmarkStatus";
import { isSucceeded, isUnfinished } from "@/domains/benchmark/lib/benchmark";
import { benchmarkHeaderFields } from "@/domains/benchmark/lib/detail-fields";
import type { Benchmark } from "@/domains/benchmark/types";
import { Loader } from "@/foundation/components/Loader";
import { useTranslation } from "@/foundation/lib/i18n";
import { displayName } from "@/foundation/role/display-name";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { MetadataTimestampMeta } from "@/foundation/scene/MetadataTimestampMeta";
import { ShowPage } from "@/foundation/scene/ShowPage";

const POLL_MS = 3_000;

export const BenchmarksShow = () => {
  const { t } = useTranslation();
  const deleteConfirmation = useBenchmarkDeleteConfirmation();
  const {
    query: { data, isLoading },
  } = useShow<Benchmark>({
    queryOptions: {
      refetchInterval: (latest) =>
        latest?.data && isUnfinished(latest.data) ? POLL_MS : false,
    },
  });
  const record = data?.data;

  if (isLoading) return <Loader className="h-4 text-primary" />;
  if (!record) return <div>{t("pages.error.notFound")}</div>;

  return (
    <BenchmarkCancelProvider>
      <ShowPage
        record={record}
        showCurrentBreadcrumb={false}
        canEdit={false}
        deleteConfirmation={deleteConfirmation}
        extraActions={() => <BenchmarkCancelAction benchmark={record} />}
      >
        <ShowPage.ObjectHeader
          title={displayName(record.metadata)}
          status={<BenchmarkStatus benchmark={record} />}
          description={
            <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
              <DetailFields
                inline
                fields={benchmarkHeaderFields}
                record={record}
              />
              <MetadataTimestampMeta metadata={record.metadata} />
            </span>
          }
        />
        <div className="mt-4 space-y-3">
          {isUnfinished(record) ? (
            <BenchmarkProgress benchmark={record} />
          ) : (
            !isSucceeded(record) && <BenchmarkEnded benchmark={record} />
          )}
          <BenchmarkResults benchmark={record} />
        </div>
      </ShowPage>
    </BenchmarkCancelProvider>
  );
};
