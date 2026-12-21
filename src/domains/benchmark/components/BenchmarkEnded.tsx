import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useTranslation } from "@/foundation/lib/i18n";
import { CreateButton } from "@/foundation/scene/CreateButton";
import { ErrorDetail } from "@/foundation/scene/ErrorDetail";
import { failureOf, resultParts } from "../lib/benchmark";
import type { Benchmark } from "../types";

/** Why a benchmark ended early, and the way to a new one. */
export function BenchmarkEnded({ benchmark }: { benchmark: Benchmark }) {
  const { t } = useTranslation();
  const failure = failureOf(benchmark);
  const { metrics } = resultParts(benchmark);

  return (
    <Alert variant={failure ? "destructive" : "default"}>
      <AlertTitle>
        {failure
          ? t("benchmarks.failure.title")
          : t("benchmarks.cancelled.title")}
      </AlertTitle>
      <AlertDescription>
        {failure ? t(failure.textKey) : t("benchmarks.cancelled.description")}
        {metrics && <p>{t("benchmarks.notices.kept")}</p>}
      </AlertDescription>
      {failure?.detail && <ErrorDetail text={failure.detail} />}
      <div className="mt-3">
        <CreateButton variant="outline" size="sm">
          {t("benchmarks.create")}
        </CreateButton>
      </div>
    </Alert>
  );
}
