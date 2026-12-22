import { describe, expect, it } from "vitest";
import type { ApiUsageRecord } from "@/domains/api-key/types";
import {
  aggregateSeries,
  buildTrend,
  changeOf,
  daysIn,
  dayTotal,
  foldRemainder,
  OTHER_SERIES_KEY,
  orderSeries,
  previousRange,
} from "@/pages/model-usage/lib/usage-series";

const record = (
  overrides: Partial<ApiUsageRecord> & { date: string },
): ApiUsageRecord => ({
  api_key_id: "key-1",
  api_key_name: "key-1",
  api_key_display_name: null,
  endpoint_type: "endpoint",
  endpoint_name: "internal",
  model_name: "model-a",
  workspace: "design-lab",
  prompt_tokens: 80,
  completion_tokens: 20,
  usage: 100,
  ...overrides,
});

const byKey = (r: ApiUsageRecord) => r.api_key_id;
const metaOfKey = (r: ApiUsageRecord) => ({
  name: r.api_key_display_name || r.api_key_name || r.api_key_id,
  description: r.api_key_description ?? null,
});

describe("aggregateSeries", () => {
  it("sums prompt/completion/usage per key and sorts by total desc", () => {
    const series = aggregateSeries(
      [
        record({ date: "2026-09-01", api_key_id: "small", usage: 10 }),
        record({
          date: "2026-09-01",
          api_key_id: "big",
          api_key_display_name: "Big key",
          api_key_description: "owned by ops",
          prompt_tokens: 240,
          completion_tokens: 60,
          usage: 300,
        }),
        record({
          date: "2026-09-02",
          api_key_id: "big",
          prompt_tokens: 160,
          completion_tokens: 40,
          usage: 200,
        }),
      ],
      byKey,
      metaOfKey,
    );

    expect(series.map((s) => s.key)).toEqual(["big", "small"]);
    expect(series[0]).toMatchObject({
      name: "Big key",
      description: "owned by ops",
      prompt: 400,
      completion: 100,
      total: 500,
    });
  });

  it("treats missing token counts as zero", () => {
    const [series] = aggregateSeries(
      [
        record({
          date: "2026-09-01",
          prompt_tokens: null,
          completion_tokens: null,
          usage: 42,
        }),
      ],
      byKey,
      metaOfKey,
    );

    expect(series).toMatchObject({ prompt: 0, completion: 0, total: 42 });
  });
});

describe("foldRemainder", () => {
  const series = [300, 200, 100, 50, 10].map((total, i) => ({
    key: `k${i}`,
    name: `key ${i}`,
    description: null,
    prompt: total * 0.8,
    completion: total * 0.2,
    total,
  }));

  it("returns the series untouched when they already fit", () => {
    expect(foldRemainder(series.slice(0, 2), 2, () => "other")).toEqual(
      series.slice(0, 2),
    );
  });

  it("folds the tail into one other series carrying the combined totals", () => {
    const folded = foldRemainder(series, 2, (n) => `Other ${n} keys`);

    expect(folded).toHaveLength(3);
    expect(folded[2]).toMatchObject({
      key: OTHER_SERIES_KEY,
      name: "Other 3 keys",
      total: 160,
      hiddenCount: 3,
    });
    expect(folded[2].prompt).toBeCloseTo(128);
    expect(folded[2].completion).toBeCloseTo(32);
  });
});

describe("buildTrend", () => {
  it("keeps every date and zero-fills series that had no usage that day", () => {
    const rows = [
      record({ date: "2026-09-02", api_key_id: "a", usage: 5 }),
      record({ date: "2026-09-01", api_key_id: "a", usage: 3 }),
      // The RPC returns one record per key/endpoint/model, so a day usually has
      // several rows for the same series and they have to add up.
      record({
        date: "2026-09-01",
        api_key_id: "a",
        endpoint_name: "other-endpoint",
        usage: 4,
      }),
      record({ date: "2026-09-01", api_key_id: "b", usage: 7 }),
    ];
    const series = aggregateSeries(rows, byKey, metaOfKey);

    expect(buildTrend(rows, series, byKey)).toEqual([
      { date: "2026-09-01", a: 7, b: 7 },
      { date: "2026-09-02", a: 5, b: 0 },
    ]);
  });

  it("gives every day of the range a point, so two charts share an axis", () => {
    const rows = [
      record({ date: "2026-09-02", api_key_id: "a", usage: 5 }),
      record({ date: "2026-08-30", api_key_id: "a", usage: 9 }),
    ];
    const series = aggregateSeries(rows, byKey, metaOfKey);
    const days = daysIn({ start: "2026-08-31", end: "2026-09-03" });

    expect(days).toEqual([
      "2026-08-31",
      "2026-09-01",
      "2026-09-02",
      "2026-09-03",
    ]);
    expect(buildTrend(rows, series, byKey, "tokens", days)).toEqual([
      { date: "2026-08-31", a: 0 },
      { date: "2026-09-01", a: 0 },
      { date: "2026-09-02", a: 5 },
      { date: "2026-09-03", a: 0 },
    ]);
  });

  it("counts requests instead of tokens when asked", () => {
    const rows = [
      {
        ...record({ date: "2026-09-01", api_key_id: "a", usage: 5 }),
        requests: 2,
      },
      {
        ...record({ date: "2026-09-01", api_key_id: "a", usage: 9 }),
        requests: 3,
      },
    ];
    const series = aggregateSeries(rows, byKey, metaOfKey);

    expect(buildTrend(rows, series, byKey, "requests")).toEqual([
      { date: "2026-09-01", a: 5 },
    ]);
  });

  it("fills the folded 'other' series with each day's remaining tokens", () => {
    const rows = [
      record({ date: "2026-09-01", api_key_id: "big", usage: 100 }),
      record({ date: "2026-09-01", api_key_id: "small-a", usage: 30 }),
      record({ date: "2026-09-01", api_key_id: "small-b", usage: 20 }),
      // A day where only the folded keys had usage: "other" carries it while
      // the charted key stays at zero.
      record({ date: "2026-09-02", api_key_id: "small-b", usage: 12 }),
    ];
    const folded = foldRemainder(
      aggregateSeries(rows, byKey, metaOfKey),
      1,
      (n) => `Other ${n} keys`,
    );

    expect(buildTrend(rows, folded, byKey)).toEqual([
      { date: "2026-09-01", big: 100, [OTHER_SERIES_KEY]: 50 },
      { date: "2026-09-02", big: 0, [OTHER_SERIES_KEY]: 12 },
    ]);
  });
});

describe("orderSeries", () => {
  const series = (key: string, total: number) => ({
    key,
    name: key,
    description: null,
    prompt: 0,
    completion: 0,
    total,
  });

  it("puts known positions first and keeps the rest in order", () => {
    const ordered = orderSeries(
      [series("x", 90), series("b", 50), series("y", 40), series("a", 10)],
      (key) => ({ a: 0, b: 1 })[key],
    );
    expect(ordered.map((s) => s.key)).toEqual(["a", "b", "x", "y"]);
  });
});

describe("previousRange", () => {
  it("is the range of the same length just before", () => {
    expect(previousRange({ start: "2026-10-01", end: "2026-10-30" })).toEqual({
      start: "2026-09-01",
      end: "2026-09-30",
    });
    expect(previousRange({ start: "2026-03-01", end: "2026-03-01" })).toEqual({
      start: "2026-02-28",
      end: "2026-02-28",
    });
  });
});

describe("changeOf", () => {
  it("is the change in percent, and null with nothing to compare with", () => {
    expect(changeOf(150, 100)).toBe(50);
    expect(changeOf(50, 100)).toBe(-50);
    expect(changeOf(50, 0)).toBeNull();
  });
});

describe("dayTotal", () => {
  const line = (key: string, excludeFromTotal = false) => ({
    key,
    name: key,
    description: null,
    prompt: 0,
    completion: 0,
    total: 0,
    excludeFromTotal,
  });

  it("adds every counted series of the day and skips the overlapping ones", () => {
    const point = { date: "2026-12-04", rd: 12, sales: 5, "team:a": 9 };
    // The day's total does not depend on which lines the legend shows.
    expect(
      dayTotal(point, [line("rd"), line("sales"), line("team:a", true)]),
    ).toBe(17);
  });

  it("counts a series without a value that day as zero", () => {
    expect(
      dayTotal({ date: "2026-12-04", rd: 3 }, [line("rd"), line("ops")]),
    ).toBe(3);
  });
});
