import type { Level } from "../types";
import { countsForConclusion, isMeasured } from "./levels";

/** One concurrency of a chart; a level without results leaves a gap. */
export type ChartPoint = {
  concurrency: string;
  value: number | null;
  /** The level timed out or had too many failures. */
  hollow: boolean;
};

const points = (
  levels: Level[],
  value: (level: Level) => number | null | undefined,
): ChartPoint[] =>
  levels.map((level) => ({
    concurrency: String(level.concurrency),
    value: isMeasured(level) ? (value(level) ?? null) : null,
    hollow: isMeasured(level) && !countsForConclusion(level),
  }));

export const speedPoints = (levels: Level[]) =>
  points(levels, (level) => level.output_tokens_per_second);

export const waitPoints = (levels: Level[]) =>
  points(levels, (level) => level.ttft_ms?.p50);

export const maxValue = (list: ChartPoint[]): number =>
  Math.max(0, ...list.map(({ value }) => value ?? 0));

export const hasHollow = (list: ChartPoint[]): boolean =>
  list.some(({ hollow }) => hollow);
