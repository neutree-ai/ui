import { useTranslation } from "@/foundation/lib/i18n";
import BaseStatus from "@/foundation/role/BaseStatus";
import { phaseTone } from "@/foundation/role/phases";
import { shownStatus, statusText } from "../lib/benchmark";
import { benchmarkPhases } from "../lib/phases";
import type { Benchmark } from "../types";

/** The phase; while the benchmark runs, the level it is at. */
export function BenchmarkStatus({ benchmark }: { benchmark: Benchmark }) {
  const { t } = useTranslation();
  const status = shownStatus(benchmark);

  return (
    <BaseStatus
      phase={status.phase}
      error_message={status.error_message}
      last_transition_time={status.last_transition_time}
      className={phaseTone(benchmarkPhases, status.phase)}
      translatedPhase={statusText(benchmark, t)}
    />
  );
}
