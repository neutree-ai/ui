import { Alert, AlertDescription } from "@/components/ui/alert";
import { useTranslation } from "@/foundation/lib/i18n";
import { useBenchmarkFormat } from "../hooks/use-benchmark-format";
import { isSucceeded, resultParts } from "../lib/benchmark";
import { skippedRequests } from "../lib/levels";
import { summarize } from "../lib/summary";
import type { Benchmark } from "../types";
import { BenchmarkSummary } from "./BenchmarkSummary";
import { LevelCharts } from "./LevelCharts";
import { LevelTable } from "./LevelTable";
import { TestConditions } from "./TestConditions";

/** Everything measured so far, from the headline figures down to the details. */
export function BenchmarkResults({ benchmark }: { benchmark: Benchmark }) {
  const { t } = useTranslation();
  const format = useBenchmarkFormat();
  const { levels, table, charts } = resultParts(benchmark);
  const summary = isSucceeded(benchmark) ? summarize(levels) : null;
  const skipped = skippedRequests(levels);

  return (
    <>
      {summary && <BenchmarkSummary summary={summary} />}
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
          turningPoint={summary?.turningPoint ?? null}
        />
      )}
      {table && (
        <LevelTable
          levels={levels}
          turningPoint={summary?.turningPoint ?? null}
        />
      )}
      <TestConditions benchmark={benchmark} />
    </>
  );
}
