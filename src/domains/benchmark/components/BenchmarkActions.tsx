import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/foundation/lib/i18n";
import { displayName } from "@/foundation/role/display-name";
import type { DeleteConfirmation } from "@/foundation/scene/DeleteConfirmDialog";
import {
  ResourceCancelAction,
  ResourceCancelProvider,
  useRequestCancel,
} from "@/foundation/scene/ResourceCancel";
import { canCancelBenchmark, isUnfinished } from "../lib/benchmark";
import type { Benchmark } from "../types";

/** Wrap the list and show pages with this. */
export function BenchmarkCancelProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <ResourceCancelProvider
      resource="benchmarks"
      texts={{
        title: t("benchmarks.cancel.title"),
        description: ({ metadata }) =>
          t("benchmarks.cancel.description", { name: displayName(metadata) }),
        confirm: t("benchmarks.cancel.confirm"),
        keep: t("benchmarks.cancel.keep"),
        success: t("benchmarks.cancel.success"),
        failed: t("benchmarks.cancel.failed"),
        noRow: t("benchmarks.cancel.noPermission"),
      }}
    >
      {children}
    </ResourceCancelProvider>
  );
}

/** Menu item; absent once the benchmark is final. */
export function BenchmarkCancelAction({ benchmark }: { benchmark: Benchmark }) {
  const { t } = useTranslation();
  if (!isUnfinished(benchmark)) return null;
  return (
    <ResourceCancelAction
      record={benchmark}
      title={t("benchmarks.cancel.action")}
      disabled={!canCancelBenchmark(benchmark)}
    />
  );
}

/** The same beside the progress, where the user watches it. */
export function BenchmarkCancelButton({ benchmark }: { benchmark: Benchmark }) {
  const { t } = useTranslation();
  const requestCancel = useRequestCancel();
  if (!canCancelBenchmark(benchmark)) return null;
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => requestCancel?.(benchmark)}
    >
      {t("benchmarks.cancel.action")}
    </Button>
  );
}

/** Deleting never waits for the job, so there is no force option. */
export const useBenchmarkDeleteConfirmation = (): DeleteConfirmation => {
  const { t } = useTranslation();
  return {
    description: t("benchmarks.delete.description"),
    allowForceDelete: false,
  };
};
