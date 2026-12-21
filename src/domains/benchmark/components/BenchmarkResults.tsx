import { Alert, AlertDescription } from "@/components/ui/alert";
import { useTranslation } from "@/foundation/lib/i18n";
import { useBenchmarkFormat } from "../hooks/use-benchmark-format";
import { isSucceeded, resultParts } from "../lib/benchmark";
import { conclude } from "../lib/conclusion";
import { skippedRequests } from "../lib/levels";
import type { Benchmark } from "../types";
import { BenchmarkConclusion } from "./BenchmarkConclusion";
import { LevelCharts } from "./LevelCharts";
import { LevelTable } from "./LevelTable";
import { MoreMetrics } from "./MoreMetrics";
import { TestConditions } from "./TestConditions";

/** Everything measured so far, from the answer down to the details. */
export function BenchmarkResults({ benchmark }: { benchmark: Benchmark }) {
  const { t } = useTranslation();
  const format = useBenchmarkFormat();
  const { levels, table, charts, metrics } = resultParts(benchmark);
  const conclusion = isSucceeded(benchmark) ? conclude(levels) : null;
  const skipped = skippedRequests(levels);

  return (
    <>
      {conclusion && <BenchmarkConclusion conclusion={conclusion} />}
      {skipped > 0 && (
        <Alert variant="info">
          <AlertDescription>
            {t("benchmarks.notices.skipped", {
              count: skipped,
              value: format.number(skipped),
            })}
          </AlertDescription>
        </Alert>
      )}
      {charts && (
        <LevelCharts
          levels={levels}
          turningPoint={conclusion?.turningPoint ?? null}
        />
      )}
      {table && <LevelTable levels={levels} />}
      {metrics && <MoreMetrics levels={levels} />}
      <TestConditions benchmark={benchmark} />
      <p className="px-1 text-xs leading-5 text-muted-foreground">
        {t("benchmarks.notices.method")}
      </p>
    </>
  );
}
