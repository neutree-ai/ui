import { describe, expect, it } from "vitest";
import {
  makePricedTarget,
  makeTarget,
  makeVersion,
} from "@/domains/billing/testing/billing-builders";
import {
  filterTargets,
  priceText,
  readUnpricedOnly,
  targetRowView,
  versionBlockedReason,
  versionRowView,
} from "./billing-display";

describe("filterTargets", () => {
  const targets = [
    makeTarget({ model: "qwen3", endpoint_name: "ep-a", status: "unpriced" }),
    makePricedTarget({ model: "glm", endpoint_name: "ep-b" }),
    makeTarget({
      model: "llama",
      endpoint_name: "QWEN-proxy",
      enabled: false,
      status: "not_metered",
    }),
  ];
  const models = (rows: typeof targets) => rows.map((row) => row.model);

  it("matches model or endpoint, ignoring case", () => {
    expect(models(filterTargets(targets, " Qwen ", false))).toEqual([
      "qwen3",
      "llama",
    ]);
  });

  it("unpriced only keeps metered rows without a price in force", () => {
    expect(models(filterTargets(targets, "", true))).toEqual(["qwen3"]);
  });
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

it.each([
  ["?unpriced=1", true],
  ["?unpriced=true", true],
  ["?unpriced=0", false],
  ["", false],
])("readUnpricedOnly(%j) is %s", (search, on) => {
  expect(readUnpricedOnly(new URLSearchParams(search))).toBe(on);
});
