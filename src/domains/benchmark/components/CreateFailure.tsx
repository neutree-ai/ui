import { useEffect, useRef } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useTranslation } from "@/foundation/lib/i18n";
import { translateApiErrorOr } from "@/foundation/scene/api-error-code";
import { ErrorDetail } from "@/foundation/scene/ErrorDetail";
import { ShowButton } from "@/foundation/scene/ShowButton";
import {
  BENCHMARK_CREATE_ERRORS,
  invalidField,
  runningBenchmark,
} from "../lib/benchmark-errors";

/** Why the benchmark was not created, scrolled into view. */
export function CreateFailure({
  error,
  workspace,
}: {
  error: unknown;
  workspace: string;
}) {
  const { t } = useTranslation();
  const running = runningBenchmark(error);
  const field = invalidField(error);
  const alert = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each error, not on every edit of the form
  useEffect(() => {
    alert.current?.scrollIntoView({ block: "center" });
  }, [error]);

  return (
    <Alert variant="destructive" ref={alert}>
      <AlertTitle>{t("benchmarks.errors.createFailed")}</AlertTitle>
      <AlertDescription>
        {running
          ? t("benchmarks.errors.alreadyRunningNamed", { name: running })
          : translateApiErrorOr(
              t,
              error,
              BENCHMARK_CREATE_ERRORS,
              "benchmarks.errors.createFailed",
            )}
      </AlertDescription>
      {field && <ErrorDetail text={field} />}
      {running && (
        <div className="mt-2">
          <ShowButton
            resource="benchmarks"
            recordItemId={running}
            meta={{ workspace }}
            variant="outline"
            size="sm"
            className="px-3"
          >
            {t("benchmarks.errors.openRunning", { name: running })}
          </ShowButton>
        </div>
      )}
    </Alert>
  );
}
