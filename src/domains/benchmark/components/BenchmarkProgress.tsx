import { Alert, AlertTitle } from "@/components/ui/alert";
import { LoadingIcon } from "@/components/ui/loading";
import { Progress } from "@/components/ui/progress";
import { useTranslation } from "@/foundation/lib/i18n";
import { ErrorDetail } from "@/foundation/scene/ErrorDetail";
import { Section } from "@/foundation/scene/Section";
import { useBenchmarkFormat } from "../hooks/use-benchmark-format";
import { type RunStage, runStage } from "../lib/benchmark";
import { finishedPercent, finishedRequests } from "../lib/levels";
import type { Benchmark } from "../types";
import { BenchmarkCancelButton } from "./BenchmarkActions";

/** What an unfinished benchmark is doing, and the problem being retried. */
export function BenchmarkProgress({ benchmark }: { benchmark: Benchmark }) {
  const { t } = useTranslation();
  const stage = runStage(benchmark);
  const error = benchmark.status?.error_message;
  if (!stage) return null;

  return (
    <Section>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
          <LoadingIcon className="mt-1 shrink-0 text-primary" />
          <Stage stage={stage} />
        </div>
        <BenchmarkCancelButton benchmark={benchmark} />
      </div>
      {error && (
        <Alert variant="warning" className="mt-5">
          <AlertTitle>{t("benchmarks.progress.retrying")}</AlertTitle>
          <ErrorDetail text={error} />
        </Alert>
      )}
    </Section>
  );
}

const Stage = ({ stage }: { stage: RunStage }) => {
  const { t } = useTranslation();
  const format = useBenchmarkFormat();

  if (stage.stage !== "running")
    return (
      <div className="min-w-0 space-y-1" role="status">
        <p className="text-base font-semibold leading-6">
          {t(`benchmarks.stage.${stage.stage}`)}
        </p>
        <p className="text-sm leading-6 text-muted-foreground">
          {t(`benchmarks.progress.${stage.stage}`)}
        </p>
      </div>
    );

  const { level, number, total } = stage;
  const finished = finishedRequests(level);
  const text = t("benchmarks.progress.level", {
    number,
    total,
    concurrency: format.number(level.concurrency),
    finished: format.number(finished),
    requests: format.number(level.requests),
  });
  return (
    <div className="min-w-0 flex-1 space-y-2">
      <p className="text-base font-semibold leading-6">{text}</p>
      <Progress
        value={finishedPercent(level)}
        aria-label={text}
        className="max-w-xl"
      />
      <p className="text-sm leading-6 text-muted-foreground">
        {t("benchmarks.progress.running")}
      </p>
    </div>
  );
};
