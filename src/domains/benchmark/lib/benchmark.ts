import type { CrudSort } from "@refinedev/core";
import type { TFunction } from "i18next";
import { displayName } from "@/foundation/role/display-name";
import type { Benchmark, Level } from "../types";
import { failureTextKey } from "./failure";
import { hasRun, isMeasured, topSpeed } from "./levels";
import { benchmarkPhases } from "./phases";

/** Newest first; `id` keeps pages apart when rows were created together. */
export const benchmarkSorters: CrudSort[] = [
  { field: "metadata->creation_timestamp", order: "desc" },
  { field: "id", order: "desc" },
];

type WithStatus = Pick<Benchmark, "status">;

/** Not final yet, or not yet seen by the controller (no phase). */
export const isUnfinished = ({ status }: WithStatus): boolean => {
  const phase = status?.phase;
  return !phase || phase === "Pending" || phase === "Running";
};

export const isSucceeded = ({ status }: WithStatus): boolean =>
  status?.phase === "Succeeded";

export const canCancelBenchmark = (benchmark: Benchmark): boolean =>
  isUnfinished(benchmark) && !benchmark.spec.cancel;

/** The status to show: a benchmark without a phase waits for the controller. */
export const shownStatus = ({ status }: WithStatus) =>
  status?.phase ? status : ({ ...status, phase: "Pending" } as const);

export type RunStage =
  | { stage: "cancelling" | "preparing" | "finishing" }
  | { stage: "running"; number: number; total: number; level: Level };

/** What an unfinished benchmark is doing; null once it is final. */
export const runStage = (benchmark: Benchmark): RunStage | null => {
  if (!isUnfinished(benchmark)) return null;
  if (benchmark.spec.cancel) return { stage: "cancelling" };

  const levels = levelsOf(benchmark);
  if (levels.every(({ state }) => state === "waiting"))
    return { stage: "preparing" };

  // Between two levels none is running, and the next one is about to start.
  const running = levels.findIndex(({ state }) => state === "running");
  const index =
    running >= 0
      ? running
      : levels.findIndex(({ state }) => state === "waiting");
  if (index < 0) return { stage: "finishing" };
  return {
    stage: "running",
    number: index + 1,
    total: levels.length,
    level: levels[index],
  };
};

/** The status chip: the phase, or the stage once there is more to say. */
export const statusText = (benchmark: Benchmark, t: TFunction): string => {
  const stage = runStage(benchmark);
  const { phase } = shownStatus(benchmark);
  if (stage?.stage === "running")
    return t("benchmarks.stage.level", {
      number: stage.number,
      total: stage.total,
    });
  if (!stage || (stage.stage === "preparing" && phase === "Pending"))
    return t(benchmarkPhases.label(phase ?? ""));
  return t(`benchmarks.stage.${stage.stage}`);
};

/** Progress and results, one per level; empty before the start. */
const levelsOf = ({ status }: WithStatus): Level[] => status?.levels ?? [];

/** Null until every level has ended: a peak of some levels says little. */
export const peakThroughput = (benchmark: Benchmark): number | null =>
  isSucceeded(benchmark) ? topSpeed(levelsOf(benchmark)) : null;

/** What there is to show of the levels. */
export const resultParts = (benchmark: Benchmark) => {
  const levels = levelsOf(benchmark);
  const measured = levels.some(isMeasured);
  return {
    levels,
    // An unfinished benchmark shows its first level as progress only.
    table: isUnfinished(benchmark) ? measured : levels.some(hasRun),
    charts: measured && levels.length > 1,
  };
};

/** Why a benchmark ended early; null when it did not fail. */
export const failureOf = ({ status }: WithStatus) =>
  status?.phase === "Failed"
    ? { textKey: failureTextKey(status.reason), detail: status.error_message }
    : null;

/** The dataset's name: as it was at the start, or as it was asked for. */
export const datasetLabel = ({ spec, status }: Benchmark): string =>
  status?.dataset ? displayName(status.dataset) : spec.dataset;

export const concurrencies = ({ spec }: Pick<Benchmark, "spec">): string =>
  spec.levels.map(({ concurrency }) => concurrency).join(" / ");
