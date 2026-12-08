import { describe, expect, it } from "vitest";
import {
  makePricedTarget,
  makeTarget,
  makeVersion,
} from "@/domains/billing/testing/billing-builders";
import {
  filterTargets,
  groupByEndpoint,
  type PriceListFilters,
  priceText,
  readPriceListFilters,
  targetRowView,
  versionBlockedReason,
  versionRowView,
  writePriceListFilters,
} from "./billing-display";

describe("filterTargets", () => {
  const targets = [
    makeTarget({ model: "qwen3", endpoint_name: "ep-a", status: "unpriced" }),
    makePricedTarget({ model: "glm", endpoint_name: "ep-b" }),
    makeTarget({
      model: "llama",
      endpoint_name: "QWEN-proxy",
      endpoint_type: "external-endpoint",
      enabled: false,
      status: "not_metered",
    }),
    makePricedTarget({
      model: "old-billed",
      endpoint_name: "gone",
      endpoint_exists: false,
    }),
    makeTarget({
      model: "old-off",
      endpoint_name: "gone",
      endpoint_exists: false,
      enabled: false,
      status: "not_metered",
    }),
  ];
  const all: PriceListFilters = {
    query: "",
    kind: "all",
    showDeleted: false,
    status: "all",
  };
  const models = (filters: Partial<PriceListFilters>) =>
    filterTargets(targets, { ...all, ...filters }).rows.map((r) => r.model);

  it("hides deleted endpoints unless still billed or asked for", () => {
    expect(models({})).toEqual(["qwen3", "glm", "llama", "old-billed"]);
    expect(models({ showDeleted: true })).toHaveLength(5);
  });

  it("matches model or endpoint, ignoring case", () => {
    expect(models({ query: " Qwen " })).toEqual(["qwen3", "llama"]);
  });

  it("filters by endpoint type and status", () => {
    expect(models({ kind: "external" })).toEqual(["llama"]);
    expect(models({ kind: "internal", status: "priced" })).toEqual([
      "glm",
      "old-billed",
    ]);
    expect(models({ status: "unpriced" })).toEqual(["qwen3"]);
  });

  it("counts statuses under the other filters only", () => {
    expect(
      filterTargets(targets, { ...all, status: "unpriced", kind: "internal" })
        .counts,
    ).toEqual({ all: 3, priced: 2, unpriced: 1, not_metered: 0 });
    expect(
      filterTargets(targets, { ...all, showDeleted: true }).counts,
    ).toEqual({ all: 5, priced: 2, unpriced: 1, not_metered: 2 });
  });
});

it("groups rows by endpoint type and name, keeping their order", () => {
  const groups = groupByEndpoint([
    makeTarget({ endpoint_name: "a", model: "m1" }),
    makePricedTarget({ endpoint_name: "b", model: "m2" }),
    makePricedTarget({ endpoint_name: "a", model: "m3" }),
    makeTarget({
      endpoint_name: "a",
      endpoint_type: "external-endpoint",
      endpoint_exists: false,
    }),
  ]);
  expect(
    groups.map((g) => [
      g.endpoint,
      g.endpointKind,
      g.targets.length,
      g.unpriced,
      g.deleted,
    ]),
  ).toEqual([
    ["a", "internal", 2, 1, false],
    ["b", "internal", 1, 0, false],
    ["a", "external", 1, 1, true],
  ]);
});

describe("targetRowView", () => {
  it("shows the price in force with its date", () => {
    expect(targetRowView(makePricedTarget())).toMatchObject({
      endpointKind: "internal",
      metered: true,
      status: "priced",
      effectiveFrom: "2026-11-01",
      price: { mode: "unified", currency: "CNY", unified: "2" },
    });
  });

  it("shows an external endpoint and a blank model as such", () => {
    expect(
      targetRowView(
        makeTarget({ endpoint_type: "external-endpoint", model: "" }),
      ),
    ).toMatchObject({ endpointKind: "external", model: null, price: null });
  });
});

describe("priceText", () => {
  it.each([
    [makePricedTarget(), "billing_prices.price.unified"],
    [
      makePricedTarget({ mode: "split", unified: null, input: 1, output: 2 }),
      "billing_prices.price.split",
    ],
    [
      makePricedTarget({
        mode: "split",
        unified: null,
        input: 1,
        output: 2,
        cache_read: 0,
      }),
      "billing_prices.price.splitCache",
    ],
  ])("%#: %s", (target, key) => {
    const price = targetRowView(target).price;
    expect(price && priceText(price).key).toBe(key);
  });
});

it("a disabled version shows no price", () => {
  expect(
    versionRowView(
      makeVersion({
        enabled: false,
        currency: null,
        mode: null,
        unified: null,
      }),
    ),
  ).toMatchObject({ disabled: true, price: null });
});

it.each([
  [true, true, null],
  [false, true, "billing_prices.readOnly"],
  [true, false, "billing_prices.configureDisabled"],
])("manage %s, metered %s -> %s", (canManage, enabled, reason) => {
  expect(versionBlockedReason(makeTarget({ enabled }), canManage)).toBe(reason);
});

describe("price list filters in the URL", () => {
  it.each([
    ["", { query: "", kind: "all", showDeleted: false, status: "all" }],
    ["?unpriced=1", { status: "unpriced" }],
    ["?unpriced=true", { status: "unpriced" }],
    ["?unpriced=0", { status: "all" }],
    ["?status=priced&unpriced=1", { status: "priced" }],
    ["?status=bogus", { status: "all" }],
    [
      "?q=qwen&type=external&deleted=1&status=not_metered",
      {
        query: "qwen",
        kind: "external",
        showDeleted: true,
        status: "not_metered",
      },
    ],
    ["?type=other", { kind: "all" }],
  ])("reads %j", (search, expected) => {
    expect(readPriceListFilters(new URLSearchParams(search))).toMatchObject(
      expected,
    );
  });

  it("writes only non-default values and drops the legacy flag on a status pick", () => {
    const next = writePriceListFilters(new URLSearchParams("unpriced=1&x=y"), {
      status: "all",
      kind: "external",
      showDeleted: true,
      query: "glm",
    });
    expect(next.toString()).toBe("x=y&q=glm&type=external&deleted=1");
    expect(
      writePriceListFilters(next, {
        kind: "all",
        showDeleted: false,
        query: "",
      }).toString(),
    ).toBe("x=y");
  });
});
