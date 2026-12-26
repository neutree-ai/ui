import type { Level } from "../types";
import { isMeasured } from "./levels";

/** One concurrency of a chart; a level without results leaves a gap. */
export type ChartPoint = {
  concurrency: string;
  value: number | null;
};

const points = (
  levels: Level[],
  value: (level: Level) => number | null | undefined,
): ChartPoint[] =>
  levels.map((level) => ({
    concurrency: String(level.concurrency),
    value: isMeasured(level) ? (value(level) ?? null) : null,
  }));

export const speedPoints = (levels: Level[]) =>
  points(levels, (level) => level.output_tokens_per_second);

export const waitPoints = (levels: Level[]) =>
  points(levels, (level) => level.ttft_ms?.p50);

export const maxValue = (list: ChartPoint[]): number =>
  Math.max(0, ...list.map(({ value }) => value ?? 0));
