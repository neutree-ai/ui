import { describe, expect, it } from "vitest";
import {
  COST_DIMENSIONS,
  type CostView,
  costQuery,
  costSearch,
  drillInto,
  drillOut,
  readCostView,
  trailingCostRange,
  unpricedPricesPath,
  visibleDimensions,
  writeCostView,
} from "./cost-query";

const ALL = [...COST_DIMENSIONS];
const BASE = { workspace: "default", from: "2026-11-01", to: "2026-11-30" };
const read = (search: string, visible = ALL) =>
  readCostView(new URLSearchParams(search), visible);

describe("view in the URL", () => {
  it("opens on the default range, split by model", () => {
    expect(read("")).toEqual({ range: null, dimension: "model", drill: null });
  });

  it("ignores a broken range and a dimension the caller does not see", () => {
    const visible = visibleDimensions({ groups: false, teams: false });
    expect(read("from=2026-11-31&to=2026-11-30&dim=team", visible)).toEqual({
      range: null,
      dimension: "model",
      drill: null,
    });
  });

  it("drills into a key and back out, through the URL", () => {
    const top: CostView = { range: null, dimension: "department", drill: null };
    const params = writeCostView(
      new URLSearchParams("from=2026-11-01&to=2026-11-30"),
      drillInto(top, "rd", "R&D"),
    );
    const inside = readCostView(params, ALL);
    expect(inside).toEqual({
      range: { start: "2026-11-01", end: "2026-11-30" },
      dimension: "model",
      drill: { dim: "department", key: "rd", label: "R&D" },
    });

    const out = readCostView(writeCostView(params, drillOut(inside)), ALL);
    expect(out).toEqual({ ...top, range: inside.range });
  });

  it("splits a model by endpoint, and never by the drilled dimension", () => {
    const top: CostView = { range: null, dimension: "model", drill: null };
    expect(drillInto(top, "qwen3", "qwen3").dimension).toBe("endpoint");
    expect(read("dim=team&within_dim=team&within_key=a").dimension).toBe(
      "model",
    );
  });

  it("keeps an empty key, such as a missing model name", () => {
    expect(read("dim=endpoint&within_dim=model&within_key=").drill).toEqual({
      dim: "model",
      key: "",
      label: "",
    });
  });
});

it("offers member, application and Team splits only to group or Team readers", () => {
  expect(visibleDimensions({ groups: false, teams: false })).toEqual([
    "model",
    "endpoint",
    "date",
  ]);
  expect(visibleDimensions({ groups: false, teams: true })).toEqual([
    "model",
    "endpoint",
    "user",
    "application",
    "team",
    "date",
  ]);
  expect(visibleDimensions({ groups: true, teams: false })).toEqual(ALL);
});

it("ends the default range on the server's today", () => {
  expect(trailingCostRange("2026-03-01")).toEqual({
    start: "2026-01-31",
    end: "2026-03-01",
  });
});

describe("costQuery", () => {
  it.each([
    {
      name: "summary",
      dimension: "model",
      keys: [],
      want: { ...BASE, dimension: "model" },
    },
    {
      name: "drill-down",
      dimension: "model",
      keys: [{ dim: "team", key: "a" }],
      want: {
        ...BASE,
        dimension: "model",
        within_dim: "team",
        within_key: "a",
      },
    },
    {
      name: "a key of the drilled split, as a filter",
      dimension: undefined,
      keys: [
        { dim: "team", key: "a" },
        { dim: "endpoint", key: "external-endpoint/proxy" },
      ],
      want: {
        ...BASE,
        within_dim: "team",
        within_key: "a",
        endpoint_type: "external-endpoint",
        endpoint_name: "proxy",
      },
    },
    {
      name: "a day narrows the range",
      dimension: undefined,
      keys: [
        { dim: "model", key: "qwen3" },
        { dim: "date", key: "2026-11-05" },
      ],
      want: {
        ...BASE,
        from: "2026-11-05",
        to: "2026-11-05",
        within_dim: "model",
        within_key: "qwen3",
      },
    },
    {
      name: "a subject key takes within_dim, the model a filter",
      dimension: undefined,
      keys: [
        { dim: "model", key: "qwen3" },
        { dim: "user", key: "u-1" },
      ],
      want: { ...BASE, within_dim: "user", within_key: "u-1", model: "qwen3" },
    },
    {
      name: "no split by the dimension the usage is narrowed to",
      dimension: "team",
      keys: [{ dim: "team", key: "a" }],
      want: { ...BASE, within_dim: "team", within_key: "a" },
    },
    {
      name: "two subject keys",
      dimension: undefined,
      keys: [
        { dim: "team", key: "a" },
        { dim: "user", key: "u-1" },
      ],
      want: null,
    },
    {
      name: "an empty model name with a subject key",
      dimension: undefined,
      keys: [
        { dim: "model", key: "" },
        { dim: "user", key: "u-1" },
      ],
      want: null,
    },
  ] as const)("$name", ({ dimension, keys, want }) => {
    expect(costQuery(BASE, dimension, keys)).toEqual(want);
  });
});

it("encodes the paging and keeps an empty within_key", () => {
  const query = {
    ...BASE,
    workspace: undefined,
    within_dim: "model" as const,
    within_key: "",
  };
  expect(costSearch(query, { limit: 100, cursor: "c1" })).toBe(
    "from=2026-11-01&to=2026-11-30&within_dim=model&within_key=&limit=100&cursor=c1",
  );
});

it("links to the unpriced rows of the model prices page", () => {
  expect(unpricedPricesPath("team a")).toBe(
    "/team%20a/billing/prices?unpriced=1",
  );
});
