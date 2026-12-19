import { describe, expect, it } from "vitest";
import {
  makePricedTarget,
  makeTarget,
} from "@/domains/billing/testing/billing-builders";
import {
  batchEditorPlans,
  combinedPriceDateBound,
  dateError,
  disablePricePayload,
  initialPriceForm,
  meteringEditorErrors,
  meteringEditorPlan,
  meteringPriceChanged,
  type PriceFormValues,
  priceDateBound,
  pricesPastUsage,
  priceVersionPayload,
  repricesToday,
  todayBound,
  validatePriceForm,
  workspaceCurrency,
} from "./price-form";

const TODAY = "2026-11-30";
const bound = todayBound(TODAY);

const form = (overrides: Partial<PriceFormValues> = {}): PriceFormValues => ({
  ...initialPriceForm(makeTarget(), "CNY"),
  effectiveFrom: "2026-11-30",
  ...overrides,
});

const KEY_ARGS = {
  p_workspace: "default",
  p_endpoint_type: "endpoint",
  p_endpoint_name: "qwen-ep",
  p_model: "qwen3",
};

describe("initialPriceForm", () => {
  it("opens a target without a price on a blank unified price", () => {
    expect(initialPriceForm(makeTarget())).toEqual({
      mode: "unified",
      currency: "",
      unified: "",
      input: "",
      output: "",
      cacheEnabled: false,
      cacheRead: "",
    });
  });

  it("takes the fallback currency when the target has none", () => {
    expect(initialPriceForm(makeTarget(), "EUR").currency).toBe("EUR");
  });

  it("prefers the target's own currency over the fallback", () => {
    const target = makePricedTarget({ currency: "USD" });
    expect(initialPriceForm(target, "EUR").currency).toBe("USD");
  });

  it("starts from the price in force, kv-cache on when cache_read is set, 0 included", () => {
    const values = initialPriceForm(
      makePricedTarget({
        mode: "split",
        currency: "USD",
        unified: null,
        input: 0.0000001,
        output: 3,
        cache_read: 0,
      }),
    );
    expect(values).toMatchObject({
      mode: "split",
      currency: "USD",
      input: "0.0000001",
      output: "3",
      cacheEnabled: true,
      cacheRead: "0",
    });
  });
});

describe("workspaceCurrency", () => {
  it("is the currency of the latest price in force, ties by code", () => {
    const at = (currency: string, from: string) =>
      makePricedTarget({ currency, effective_from: from });
    expect(
      workspaceCurrency([at("USD", "2026-11-01"), at("JPY", "2026-11-20")]),
    ).toBe("JPY");
    expect(
      workspaceCurrency([at("USD", "2026-11-20"), at("EUR", "2026-11-20")]),
    ).toBe("EUR");
  });

  it("is null when nothing is priced", () => {
    expect(workspaceCurrency([])).toBeNull();
    expect(workspaceCurrency([makeTarget()])).toBeNull();
  });
});

describe("validatePriceForm", () => {
  it.each([
    {
      name: "blank unified",
      values: { unified: "" },
      field: "unified",
      key: "required",
    },
    {
      name: "negative",
      values: { unified: "-1" },
      field: "unified",
      key: "price",
    },
    {
      name: "not a number",
      values: { unified: "1e3" },
      field: "unified",
      key: "price",
    },
    {
      name: "two-letter currency",
      values: { unified: "1", currency: "CN" },
      field: "currency",
      key: "currency",
    },
    {
      name: "no currency chosen",
      values: { unified: "1", currency: "" },
      field: "currency",
      key: "currency",
    },
    {
      name: "impossible date",
      values: { unified: "1", effectiveFrom: "2026-02-30" },
      field: "effectiveFrom",
      key: "date",
    },
    {
      name: "blank date",
      values: { unified: "1", effectiveFrom: " " },
      field: "effectiveFrom",
      key: "required",
    },
  ])("$name -> $field $key", ({ values, field, key }) => {
    expect(validatePriceForm(form(values), bound)).toEqual({
      [field]: `billing_prices.validation.${key}`,
    });
  });

  it("accepts 0 as a free price and a lowercase currency", () => {
    expect(
      validatePriceForm(form({ unified: "0", currency: "usd" }), bound),
    ).toEqual({});
  });

  it("checks only the fields of the current mode", () => {
    expect(
      validatePriceForm(form({ mode: "split", unified: "bad" }), bound),
    ).toEqual({
      input: "billing_prices.validation.required",
      output: "billing_prices.validation.required",
    });
    expect(
      validatePriceForm(
        form({ mode: "split", input: "1", output: "2", cacheEnabled: true }),
        bound,
      ),
    ).toEqual({ cacheRead: "billing_prices.validation.required" });
  });

  it("checks the date against the bound it is given", () => {
    const first = priceDateBound(
      makeTarget({ first_usage_date: "2026-11-01" }),
      TODAY,
    );
    expect(
      validatePriceForm(
        form({ unified: "1", effectiveFrom: "2026-10-31" }),
        first,
      ),
    ).toEqual({ effectiveFrom: "billing_prices.validation.beforeFirstUsage" });
  });
});

describe("combined metering form", () => {
  it("turning metering on with blank price fields does not create a price", () => {
    expect(meteringPriceChanged(makeTarget(), form())).toBe(false);
  });

  it("counts split prices entered for an unpriced target as a change", () => {
    expect(
      meteringPriceChanged(makeTarget(), form({ mode: "split", output: "2" })),
    ).toBe(true);
  });

  it("recognizes the current version as unchanged, including implied cache price", () => {
    const target = makePricedTarget({
      mode: "split",
      unified: null,
      input: 1,
      output: 2,
      cache_read: null,
    });
    const values: PriceFormValues = {
      ...initialPriceForm(target),
      effectiveFrom: "2026-12-01",
    };
    expect(meteringPriceChanged(target, values)).toBe(false);
    values.input = "1.1";
    expect(meteringPriceChanged(target, values)).toBe(true);
  });

  const off = makePricedTarget({ enabled: false, status: "not_metered" });
  const priced = makePricedTarget();
  const unpriced = makeTarget({ enabled: true });
  const unchanged = { ...initialPriceForm(priced), effectiveFrom: TODAY };
  const changed = { ...unchanged, unified: "9" };
  it.each([
    {
      name: "metering on, price untouched",
      target: off,
      metering: true,
      pricing: true,
      values: unchanged,
      expected: { metering: true, version: undefined },
    },
    {
      name: "metering on with a new price",
      target: off,
      metering: true,
      pricing: true,
      values: changed,
      expected: { metering: true, version: "activate" },
    },
    {
      name: "metering on, pricing off",
      target: off,
      metering: true,
      pricing: false,
      values: unchanged,
      expected: { metering: true, version: "disable" },
    },
    {
      name: "metering off writes no version",
      target: priced,
      metering: false,
      pricing: false,
      values: unchanged,
      expected: { metering: false, version: undefined },
    },
    {
      name: "first price",
      target: unpriced,
      metering: true,
      pricing: true,
      values: form(),
      expected: { metering: undefined, version: "activate" },
    },
    {
      name: "pricing off without an active price",
      target: unpriced,
      metering: true,
      pricing: false,
      values: form(),
      expected: null,
    },
    {
      name: "nothing changed",
      target: priced,
      metering: true,
      pricing: true,
      values: unchanged,
      expected: null,
    },
  ])(
    "plans the single editor: $name",
    ({ target, metering, pricing, values, expected }) => {
      const plan = meteringEditorPlan(target, metering, pricing, values);
      expect(
        plan && { metering: plan.metering, version: plan.priceVersion?.kind },
      ).toEqual(expected);
    },
  );

  const invalid = form({ unified: "-1", effectiveFrom: "2026-11-01" });
  it.each([
    {
      name: "metering off checks nothing",
      metering: false,
      pricing: true,
      writes: true,
      expected: {},
    },
    {
      name: "pricing on checks the whole price",
      metering: true,
      pricing: true,
      writes: false,
      expected: {
        unified: "billing_prices.validation.price",
        effectiveFrom: "billing_prices.validation.beforeToday",
      },
    },
    {
      name: "pricing off checks only the date",
      metering: true,
      pricing: false,
      writes: true,
      expected: { effectiveFrom: "billing_prices.validation.beforeToday" },
    },
    {
      name: "pricing off without a version checks nothing",
      metering: true,
      pricing: false,
      writes: false,
      expected: {},
    },
  ])("$name", ({ metering, pricing, writes, expected }) => {
    expect(
      meteringEditorErrors(invalid, bound, {
        meteringEnabled: metering,
        pricingEnabled: pricing,
        writesVersion: writes,
      }),
    ).toEqual(expected);
  });

  it("uses the most restrictive date accepted by every selected target", () => {
    const first = makeTarget({ first_usage_date: "2026-11-01" });
    const later = makeTarget({ first_usage_date: "2026-11-10" });
    expect(combinedPriceDateBound([first, later], TODAY)).toEqual({
      min: "2026-11-10",
      tooEarly: "billing_prices.validation.beforeFirstUsage",
    });
    expect(
      combinedPriceDateBound(
        [first, makePricedTarget({ first_usage_date: "2026-11-01" })],
        TODAY,
      ),
    ).toEqual(bound);
  });

  const enabled = makeTarget({ endpoint_name: "enabled", enabled: true });
  const disabled = makeTarget({ endpoint_name: "disabled", enabled: false });
  const active = makePricedTarget({ endpoint_name: "active" });
  const price = form({ unified: "2", currency: "CNY" });
  it.each([
    {
      name: "pricing on prices every target",
      targets: [enabled, disabled],
      pricing: true,
      expected: [
        ["enabled", undefined, "activate"],
        ["disabled", true, "activate"],
      ],
    },
    {
      name: "pricing untouched writes metering only",
      targets: [enabled, disabled],
      pricing: null,
      expected: [["disabled", true, undefined]],
    },
    {
      name: "pricing off disables only active prices",
      targets: [active, enabled],
      pricing: false,
      expected: [["active", undefined, "disable"]],
    },
  ])("plans a bulk edit: $name", ({ targets, pricing, expected }) => {
    expect(
      batchEditorPlans(targets, true, pricing, price).map((plan) => [
        plan.target.endpoint_name,
        plan.metering,
        plan.priceVersion?.kind,
      ]),
    ).toEqual(expected);
  });
});

describe("priceDateBound", () => {
  it("lets the first price start on the first day of usage", () => {
    expect(
      priceDateBound(makeTarget({ first_usage_date: "2026-11-01" }), TODAY),
    ).toEqual({
      min: "2026-11-01",
      tooEarly: "billing_prices.validation.beforeFirstUsage",
    });
  });

  it("keeps a target without usage at today", () => {
    expect(priceDateBound(makeTarget(), TODAY)).toEqual(bound);
  });

  it("keeps a first price at today when usage starts today", () => {
    expect(
      priceDateBound(makeTarget({ first_usage_date: TODAY }), TODAY),
    ).toEqual(bound);
  });

  it("keeps a target with any version at today, a disabled one included", () => {
    expect(
      priceDateBound(
        makeTarget({ has_versions: true, first_usage_date: "2026-11-01" }),
        TODAY,
      ),
    ).toEqual(bound);
    expect(priceDateBound(makePricedTarget(), TODAY)).toEqual(bound);
  });
});

describe("dateError", () => {
  it.each([
    { name: "blank", value: " ", error: "billing_prices.validation.required" },
    {
      name: "not a real day",
      value: "2026-02-30",
      error: "billing_prices.validation.date",
    },
    {
      name: "before the bound",
      value: "2026-11-29",
      error: "billing_prices.validation.beforeToday",
    },
    { name: "the bound, padded", value: " 2026-11-30 ", error: undefined },
    { name: "after the bound", value: "2026-12-01", error: undefined },
  ])("$name -> $error", ({ value, error }) => {
    expect(dateError(value, bound)).toBe(error);
  });
});

describe("pricesPastUsage", () => {
  it.each([
    { name: "a day before today", date: "2026-11-01", past: true },
    { name: "today", date: TODAY, past: false },
    { name: "tomorrow", date: "2026-12-01", past: false },
    { name: "a malformed date", date: "2026-11-3", past: false },
  ])("$name -> $past", ({ date, past }) => {
    expect(pricesPastUsage(date, TODAY)).toBe(past);
  });
});

describe("priceVersionPayload", () => {
  it("sends the unified price only, as text, with the currency upper-cased", () => {
    expect(
      priceVersionPayload(
        makeTarget(),
        form({ unified: " 1.50 ", input: "9", currency: "usd" }),
      ),
    ).toEqual({
      ...KEY_ARGS,
      p_effective_from: "2026-11-30",
      p_currency: "USD",
      p_mode: "unified",
      p_enabled: true,
      p_unified: "1.50",
    });
  });

  it("sends split prices, with cache_read only while kv-cache is on", () => {
    const split = form({
      mode: "split",
      unified: "7",
      input: "1",
      output: "2",
      cacheRead: "0.5",
    });
    expect(priceVersionPayload(makeTarget(), split)).toMatchObject({
      p_mode: "split",
      p_input: "1",
      p_output: "2",
    });
    expect(priceVersionPayload(makeTarget(), split)).not.toHaveProperty(
      "p_cache_read",
    );
    expect(priceVersionPayload(makeTarget(), split)).not.toHaveProperty(
      "p_unified",
    );
    expect(
      priceVersionPayload(makeTarget(), { ...split, cacheEnabled: true }),
    ).toMatchObject({ p_cache_read: "0.5" });
  });
});

it("a disabled version carries only its date", () => {
  expect(disablePricePayload(makeTarget(), "2026-12-01")).toEqual({
    ...KEY_ARGS,
    p_effective_from: "2026-12-01",
    p_enabled: false,
  });
});

describe("repricesToday", () => {
  it.each([
    { name: "today", date: TODAY, reprices: true },
    { name: "today, padded", date: ` ${TODAY} `, reprices: true },
    { name: "tomorrow", date: "2026-12-01", reprices: false },
    { name: "yesterday", date: "2026-11-29", reprices: false },
  ])("$name -> $reprices", ({ date, reprices }) => {
    expect(repricesToday(date, TODAY)).toBe(reprices);
  });
});
