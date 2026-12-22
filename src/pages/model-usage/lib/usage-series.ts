import dayjs from "dayjs";
import type { ApiUsageRecord } from "@/domains/api-key/types";
import type { DateRange } from "@/foundation/role/DateRangePicker";
import { EMPTY_VALUE } from "@/foundation/type/EmptyValue";

// One aggregated series — in the multi-day chart a line, in the single-day
// chart a bar. `prompt`/`completion` are what the stacked day bars need; the
// trend chart only reads `total`.
export type UsageSeries = {
  key: string;
  name: string;
  description: string | null;
  // An API key's technical name, when `name` is its display name.
  technicalName?: string | null;
  prompt: number;
  completion: number;
  total: number;
  // Only set when the rows carry a request count (usage by group).
  requests?: number;
  // Only set on the folded "other" series: how many series it stands for.
  hiddenCount?: number;
  // Overlaps another series on the same chart, so a total must not add it.
  excludeFromTotal?: boolean;
  // What the name is, shown as a tag beside it where series of several types
  // share a chart.
  kind?: NameKind;
};

/** The types a scope or series name can be tagged with. */
export type NameKind =
  | "department"
  | "team"
  | "scenario"
  | "application"
  | "user";

// The synthetic series that carries every series outside the top K. It has one
// definition because the chart, the tooltip and the tests all branch on it.
export const OTHER_SERIES_KEY = "__other";
// The fold of a second family of series on the same chart (Teams and
// scenarios beside departments); it needs a key of its own.
export const OTHER_TEAMS_SERIES_KEY = "__other_teams";
export const isOtherSeries = (key: string) =>
  key === OTHER_SERIES_KEY || key === OTHER_TEAMS_SERIES_KEY;

type SeriesMeta = {
  name: string;
  description: string | null;
  technicalName?: string | null;
};

type UsageRow = Pick<
  ApiUsageRecord,
  "usage" | "prompt_tokens" | "completion_tokens"
> & { requests?: number };

/**
 * A day's total over every series that counts toward it, shown or hidden:
 * hiding a line in the legend does not change what the day used.
 */
export const dayTotal = (
  point: Readonly<Record<string, unknown>>,
  series: Iterable<UsageSeries>,
) => {
  let total = 0;
  for (const s of series) {
    if (s.excludeFromTotal) continue;
    const value = Number(point[s.key] ?? 0);
    if (Number.isFinite(value)) total += value;
  }
  return total;
};

/** `part` as a percentage of `whole`; 0 when there is nothing to share. */
export const shareOf = (part: number, whole: number) =>
  whole > 0 ? (part / whole) * 100 : 0;

export const formatShare = (part: number, whole: number) =>
  whole > 0 ? `${shareOf(part, whole).toFixed(1)}%` : "0%";

/** The range of the same length that ends the day before `range` starts. */
export function previousRange({ start, end }: DateRange): DateRange {
  const days = dayjs(end).diff(dayjs(start), "day") + 1;
  const previousEnd = dayjs(start).subtract(1, "day");
  return {
    start: previousEnd.subtract(days - 1, "day").format("YYYY-MM-DD"),
    end: previousEnd.format("YYYY-MM-DD"),
  };
}

/**
 * How much `current` changed from `previous`, in percent; null when there is
 * nothing to compare with.
 */
export const changeOf = (current: number, previous: number): number | null =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

/** The model a usage row names; rows without one share the empty value. */
export const modelOf = (r: { model_name: string | null }) =>
  // empty-value-ok: stable aggregation key for rows without a model
  r.model_name ?? EMPTY_VALUE;

// Sums usage into one series per key, biggest total first. Each series takes
// its name, description and any further fields from its first row's meta.
export function aggregateSeries<
  R extends UsageRow,
  M extends SeriesMeta = SeriesMeta,
>(
  rows: R[],
  keyOf: (r: R) => string,
  metaOf: (r: R) => M,
): (UsageSeries & M)[] {
  const byKey = new Map<string, UsageSeries & M>();
  for (const r of rows) {
    const key = keyOf(r);
    let series = byKey.get(key);
    if (!series) {
      series = { ...metaOf(r), key, prompt: 0, completion: 0, total: 0 };
      byKey.set(key, series);
    }
    series.prompt += r.prompt_tokens ?? 0;
    series.completion += r.completion_tokens ?? 0;
    series.total += r.usage ?? 0;
    if (r.requests !== undefined) {
      series.requests = (series.requests ?? 0) + r.requests;
    }
  }
  return [...byKey.values()].sort((a, b) => b.total - a.total);
}

// Puts the series with a known position first, in that order; the others
// follow in their current order.
export function orderSeries(
  series: UsageSeries[],
  positionOf: (key: string) => number | undefined,
): UsageSeries[] {
  const rank = (s: UsageSeries) =>
    positionOf(s.key) ?? Number.POSITIVE_INFINITY;
  return [...series].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    return ra === rb ? 0 : ra < rb ? -1 : 1;
  });
}

// Keeps the `limit` biggest series and folds the rest into one "other" series
// holding their combined totals. A list that already fits is returned as-is, so
// a small workspace never sees an empty "other" entry.
//
// Why fold at all: every series is a tooltip row, and a tooltip taller than the
// chart card overflows it. Folding bounds the row count at limit + 1.
export function foldRemainder(
  series: UsageSeries[],
  limit: number,
  otherName: (hiddenCount: number) => string,
): UsageSeries[] {
  if (series.length <= limit) return series;
  const rest = series.slice(limit);
  return [
    ...series.slice(0, limit),
    {
      key: OTHER_SERIES_KEY,
      name: otherName(rest.length),
      description: null,
      prompt: rest.reduce((sum, s) => sum + s.prompt, 0),
      completion: rest.reduce((sum, s) => sum + s.completion, 0),
      total: rest.reduce((sum, s) => sum + s.total, 0),
      hiddenCount: rest.length,
    },
  ];
}

/** What the trend chart counts: tokens, or requests (usage by group only). */
export type TrendMetric = "tokens" | "requests";

/** Every date of the range, so charts of one page share an x-axis. */
export function daysIn({ start, end }: DateRange): string[] {
  const days: string[] = [];
  for (
    let day = dayjs(start);
    !day.isAfter(dayjs(end), "day");
    day = day.add(1, "day")
  ) {
    days.push(day.format("YYYY-MM-DD"));
  }
  return days;
}

type TrendRow = Pick<ApiUsageRecord, "date" | "usage"> & { requests?: number };

// Rows for the multi-day trend chart: one row per date with a numeric field per
// series. Days a series did not use get 0 rather than a gap, so every line stays
// continuous across the window.
export function buildTrend<R extends TrendRow>(
  rows: R[],
  series: UsageSeries[],
  keyOf: (r: R) => string,
  metric: TrendMetric = "tokens",
  days: string[] = [],
): Array<Record<string, number | string>> {
  // With a range, the axis is exactly its days: days with no usage still get a
  // point and rows outside it are dropped, so trends built over the same range
  // line up point for point.
  const byDate = new Map<string, Record<string, number>>(
    days.map((day) => [day, {}]),
  );
  for (const r of rows) {
    if (days.length > 0 && !byDate.has(r.date)) continue;
    const key = keyOf(r);
    const day = byDate.get(r.date) ?? {};
    const value = metric === "requests" ? (r.requests ?? 0) : (r.usage ?? 0);
    day[key] = (day[key] ?? 0) + value;
    byDate.set(r.date, day);
  }
  // The folded "other" series has no key of its own in the rows: foldRemainder
  // aggregates the tail over the whole window, so keyOf never returns
  // OTHER_SERIES_KEY. Without the branch below it would stay 0 on every day —
  // the charted lines look right, but the tooltip loses the hidden keys and
  // their tokens from the day total. A day's other is whatever is left of that
  // day's total once the charted series are removed.
  const hasOther = series.some((s) => s.key === OTHER_SERIES_KEY);
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, perSeries]) => {
      const point: Record<string, number | string> = { date };
      let chartedTotal = 0;
      for (const s of series) {
        if (s.key === OTHER_SERIES_KEY) continue;
        const value = perSeries[s.key] ?? 0;
        point[s.key] = value;
        chartedTotal += value;
      }
      if (hasOther) {
        const dayTotal = Object.values(perSeries).reduce(
          (sum, value) => sum + value,
          0,
        );
        point[OTHER_SERIES_KEY] = Math.max(0, dayTotal - chartedTotal);
      }
      return point;
    });
}
