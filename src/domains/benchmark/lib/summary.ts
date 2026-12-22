import type { Level } from "../types";
import { countsForConclusion, isMeasured, topSpeed } from "./levels";
import { NEAR_TOP_RATIO } from "./thresholds";

export type BenchmarkSummary = {
  /** The highest output throughput among the levels that count. */
  peak: number | null;
  /** The lowest concurrency that reaches 90% of the peak, when it is not the highest. */
  turningPoint: number | null;
  /** TTFT P50 at the turning point, in milliseconds. */
  turningTtft: number | null;
  /** Concurrencies of the levels that ran but do not count. */
  excluded: number[];
};

/** The headline figures of the levels, which go from low to high. */
export const summarize = (levels: Level[]): BenchmarkSummary => {
  const counted = levels.filter(countsForConclusion);
  const excluded = levels
    .filter(
      (level) =>
        !countsForConclusion(level) &&
        (level.state === "timed_out" ||
          level.state === "failed" ||
          (level.state === "completed" && isMeasured(level))),
    )
    .map(({ concurrency }) => concurrency);
  const peak = topSpeed(levels);
  const highest = counted[counted.length - 1];
  const turning =
    peak === null
      ? undefined
      : counted.find(
          (l) => l.output_tokens_per_second >= peak * NEAR_TOP_RATIO,
        );
  // At the highest level that counts, throughput may still be rising.
  if (!turning || turning === highest)
    return { peak, turningPoint: null, turningTtft: null, excluded };
  return {
    peak,
    turningPoint: turning.concurrency,
    turningTtft: turning.ttft_ms.p50,
    excluded,
  };
};
