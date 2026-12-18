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
  meteringEditorActions,
  meteringPriceChanged,
  meteringPriceWriteOrder,
  type PriceFormValues,
  priceDateBound,
  pricesPastUsage,
  priceVersionPayload,
  repricesToday,
  todayBound,
  validateMeteringForm,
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
    const values = form();
    expect(meteringPriceChanged(makeTarget(), values)).toBe(false);
    expect(validateMeteringForm(values, bound, true, false)).toEqual({});
  });

  it("ignores invalid price fields while metering is off", () => {
    const values = form({ unified: "-1", currency: "" });
    expect(validateMeteringForm(values, bound, false, true)).toEqual({});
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

  it("turns a combined edit into the minimal set of RPCs", () => {
    const target = makePricedTarget({ enabled: false, status: "not_metered" });
    expect(meteringEditorActions(target, true, true, false)).toEqual({
      setMetering: true,
      priceAction: "none",
    });
    expect(meteringEditorActions(target, true, true, true)).toEqual({
      setMetering: true,
      priceAction: "activate",
    });
    expect(meteringEditorActions(target, true, false, false)).toEqual({
      setMetering: true,
      priceAction: "disable",
    });
    expect(
      meteringEditorActions(makeTarget({ enabled: false }), false, true, false),
    ).toEqual({
      setMetering: false,
      priceAction: "activate",
    });
  });

  it.each([
    {
      enabled: false,
      metering: true,
      priceVersion: true,
      expected: { enableBeforePrice: true, disableAfterPrice: false },
    },
    {
      enabled: true,
      metering: false,
      priceVersion: true,
      expected: { enableBeforePrice: false, disableAfterPrice: true },
    },
    {
      enabled: true,
      metering: false,
      priceVersion: false,
      expected: { enableBeforePrice: false, disableAfterPrice: false },
    },
  ])(
    "orders the metering write around a price version: $enabled / $metering / $priceVersion",
    ({ enabled, metering, priceVersion, expected }) => {
      expect(
        meteringPriceWriteOrder(
          makeTarget({ enabled }),
          metering,
          priceVersion,
        ),
      ).toEqual(expected);
    },
  );

  it("uses the most restrictive date accepted by every selected target", () => {
    const first = makeTarget({ first_usage_date: "2026-11-01" });
    const later = makeTarget({ first_usage_date: "2026-11-10" });
    expect(combinedPriceDateBound([first, later], TODAY).min).toBe(
      "2026-11-10",
    );
    expect(
      combinedPriceDateBound(
        [first, makePricedTarget({ first_usage_date: "2026-11-01" })],
        TODAY,
      ).min,
    ).toBe(TODAY);
  });

  it("builds explicit metering and pricing plans for a bulk edit", () => {
    const enabled = makeTarget({ endpoint_name: "enabled", enabled: true });
    const disabled = makeTarget({ endpoint_name: "disabled", enabled: false });
    const price = form({ unified: "2", currency: "CNY" });
    expect(
      batchEditorPlans([enabled, disabled], true, true, price).map((plan) => ({
        endpoint: plan.target.endpoint_name,
        metering: plan.metering,
        priceKind: plan.priceVersion?.kind,
      })),
    ).toEqual([
      { endpoint: "enabled", metering: undefined, priceKind: "activate" },
      { endpoint: "disabled", metering: true, priceKind: "activate" },
    ]);
    expect(batchEditorPlans([enabled, disabled], true, null, price)).toEqual([
      { target: disabled, metering: true },
    ]);
    expect(
      batchEditorPlans([makePricedTarget(), enabled], true, false, price).map(
        (plan) => plan.priceVersion,
      ),
    ).toEqual([{ kind: "disable", effectiveFrom: "2026-11-30" }]);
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
