import { describe, expect, it } from "vitest";
import {
  makePricedTarget,
  makeTarget,
} from "@/domains/billing/testing/billing-builders";
import {
  dateError,
  disablePricePayload,
  initialPriceForm,
  type PriceFormValues,
  priceDateBound,
  pricesPastUsage,
  priceVersionPayload,
  repricesToday,
  todayBound,
  validatePriceForm,
} from "./price-form";

const TODAY = "2026-11-30";
const bound = todayBound(TODAY);

const form = (overrides: Partial<PriceFormValues> = {}): PriceFormValues => ({
  ...initialPriceForm(makeTarget(), "2026-11-30", "CNY"),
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
  it("opens a target without a price on a blank unified price starting tomorrow", () => {
    expect(initialPriceForm(makeTarget(), "2026-11-30")).toMatchObject({
      mode: "unified",
      currency: "",
      unified: "",
      cacheEnabled: false,
      effectiveFrom: "2026-12-01",
    });
  });

  it("takes the currency from the workspace's last choice when the target has none", () => {
    expect(initialPriceForm(makeTarget(), "2026-11-30", "EUR").currency).toBe(
      "EUR",
    );
  });

  it("prefers the target's own currency over the last choice", () => {
    const target = makePricedTarget({ currency: "USD" });
    expect(initialPriceForm(target, "2026-11-30", "EUR").currency).toBe("USD");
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
      "2026-11-30",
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

  it("refuses a date before the bound with the bound's message", () => {
    expect(
      validatePriceForm(
        form({ unified: "1", effectiveFrom: "2026-11-29" }),
        bound,
      ),
    ).toEqual({ effectiveFrom: "billing_prices.validation.beforeToday" });
    const first = priceDateBound(
      makeTarget({ first_usage_date: "2026-11-01" }),
      TODAY,
    );
    expect(
      validatePriceForm(
        form({ unified: "1", effectiveFrom: "2026-11-01" }),
        first,
      ),
    ).toEqual({});
    expect(
      validatePriceForm(
        form({ unified: "1", effectiveFrom: "2026-10-31" }),
        first,
      ),
    ).toEqual({ effectiveFrom: "billing_prices.validation.beforeFirstUsage" });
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
  it("checks the format before the bound", () => {
    expect(dateError(" ", bound)).toBe("billing_prices.validation.required");
    expect(dateError("2026-02-30", bound)).toBe(
      "billing_prices.validation.date",
    );
    expect(dateError("2026-11-29", bound)).toBe(
      "billing_prices.validation.beforeToday",
    );
    expect(dateError(" 2026-11-30 ", bound)).toBeUndefined();
    expect(dateError("2026-12-01", bound)).toBeUndefined();
  });
});

describe("pricesPastUsage", () => {
  it("is true only for a valid date before today", () => {
    expect(pricesPastUsage("2026-11-01", TODAY)).toBe(true);
    expect(pricesPastUsage(TODAY, TODAY)).toBe(false);
    expect(pricesPastUsage("2026-12-01", TODAY)).toBe(false);
    expect(pricesPastUsage("2026-11-3", TODAY)).toBe(false);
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
  it("is true only for today's date", () => {
    expect(repricesToday("2026-11-30", "2026-11-30")).toBe(true);
    expect(repricesToday(" 2026-11-30 ", "2026-11-30")).toBe(true);
    expect(repricesToday("2026-12-01", "2026-11-30")).toBe(false);
    expect(repricesToday("2026-11-29", "2026-11-30")).toBe(false);
  });
});
