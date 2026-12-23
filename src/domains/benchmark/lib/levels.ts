import type { Level, LevelError } from "../types";
import { MIN_SUCCESS_RATIO } from "./thresholds";

export const finishedRequests = ({ succeeded, failed }: Level): number =>
  succeeded + failed;

export const finishedPercent = (level: Level): number =>
  Math.min(100, (finishedRequests(level) / level.requests) * 100);

/** Successful of the finished requests; null when none finished. */
export const successRatio = (level: Level): number | null => {
  const finished = finishedRequests(level);
  return finished > 0 ? level.succeeded / finished : null;
};

type MeasuredLevel = Level & {
  output_tokens_per_second: number;
  ttft_ms: NonNullable<Level["ttft_ms"]>;
};

/** Has results: it ended with at least one successful request. */
export const isMeasured = (level: Level): level is MeasuredLevel =>
  level.output_tokens_per_second != null && level.ttft_ms != null;

/** Good enough to count towards the peak and the turning point. */
export const countsForConclusion = (level: Level): level is MeasuredLevel =>
  isMeasured(level) &&
  level.state === "completed" &&
  (successRatio(level) ?? 0) >= MIN_SUCCESS_RATIO;

/** The level the summary names as the turning point. */
export const isTurningLevel = (
  level: Level,
  turningPoint: number | null,
): boolean => level.concurrency === turningPoint;

/** Completed with too many failed requests to count. */
export const hasTooManyFailures = (level: Level): boolean =>
  level.state === "completed" && (successRatio(level) ?? 1) < MIN_SUCCESS_RATIO;

/** Ran at least in part, so it has a row worth showing. */
export const hasRun = (level: Level): boolean =>
  level.state === "failed" ||
  level.state === "timed_out" ||
  finishedRequests(level) > 0;

/** The highest speed among the levels that count; null without one. */
export const topSpeed = (levels: Level[] | null | undefined): number | null => {
  const speeds = (levels ?? [])
    .filter(countsForConclusion)
    .map((level) => level.output_tokens_per_second);
  return speeds.length ? Math.max(...speeds) : null;
};

/** Rows of the dataset left out as too long, the same for every level. */
export const skippedRequests = (levels: Level[]): number =>
  Math.max(0, ...levels.map((level) => level.skipped_too_long ?? 0));

type Outcome = {
  key: string;
  tone: "muted" | "notice" | "serious";
};

/** What to say beside a level that did not simply complete. */
export const levelOutcome = (level: Level): Outcome | null => {
  switch (level.state) {
    case "waiting":
      return { key: "benchmarks.outcome.waiting", tone: "muted" };
    case "running":
      return { key: "benchmarks.outcome.running", tone: "muted" };
    case "timed_out":
      return { key: "benchmarks.outcome.timedOut", tone: "notice" };
    case "failed":
      return { key: "benchmarks.outcome.failed", tone: "serious" };
    case "incomplete":
      return finishedRequests(level) > 0
        ? { key: "benchmarks.outcome.incomplete", tone: "muted" }
        : { key: "benchmarks.outcome.notRun", tone: "muted" };
    default:
      return null;
  }
};

/** The part of the input served from the cache; null when not reported. */
export const cacheHit = ({ cache_hit_ratio }: Level): number | null =>
  cache_hit_ratio ?? null;

/** The most frequent failure as the server answered it. */
export const errorText = ({ status, message }: LevelError): string =>
  status ? `HTTP ${status}\n${message}` : message;
