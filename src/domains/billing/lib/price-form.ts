import { targetParams } from "@/domains/billing/lib/billing-rpc";
import type {
  BillingTarget,
  BillingTargetKey,
  PriceMode,
} from "@/domains/billing/types";
import { isValidDate } from "./billing-date";
import { formatPrice } from "./billing-display";
import { CURRENCY_RE, normalizeCurrency } from "./currency";

/** The drawer's inputs, kept as typed text until saved. */
export type PriceFormValues = {
  mode: PriceMode;
  currency: string;
  unified: string;
  input: string;
  output: string;
  /** Not stored: on when the version has a cache_read price. */
  cacheEnabled: boolean;
  cacheRead: string;
  effectiveFrom: string;
};

export type PriceFormField =
  | "currency"
  | "unified"
  | "input"
  | "output"
  | "cacheRead"
  | "effectiveFrom";

/** i18n key per invalid field. */
type PriceFormErrors = Partial<Record<PriceFormField, string>>;

const PRICE_RE = /^\d+(\.\d+)?$/;

const text = (value: number | null) => formatPrice(value) ?? "";

/**
 * The currency of the workspace's latest price in force: the latest
 * `effective_from`, ties by currency code. Null when nothing is priced.
 */
export const workspaceCurrency = (
  targets: readonly BillingTarget[],
): string | null => {
  const priced = targets.flatMap((t) =>
    t.currency && t.effective_from
      ? [{ currency: t.currency, from: t.effective_from }]
      : [],
  );
  priced.sort(
    (a, b) =>
      b.from.localeCompare(a.from) || a.currency.localeCompare(b.currency),
  );
  return priced[0]?.currency ?? null;
};

/**
 * Opens on the price in force, or on a blank unified price. The currency has
 * no default: it is the target's own, else the workspace's latest price
 * currency (`workspaceCurrency`), else empty and the user must choose. The
 * date is the drawer's.
 */
export const initialPriceForm = (
  target: BillingTarget,
  fallbackCurrency: string | null = null,
): Omit<PriceFormValues, "effectiveFrom"> => ({
  mode: target.mode ?? "unified",
  currency: target.currency ?? fallbackCurrency ?? "",
  unified: text(target.unified),
  input: text(target.input),
  output: text(target.output),
  cacheEnabled: target.cache_read != null,
  cacheRead: text(target.cache_read),
});

const priceError = (value: string) => {
  const v = value.trim();
  if (!v) return "billing_prices.validation.required";
  return PRICE_RE.test(v) ? undefined : "billing_prices.validation.price";
};

/** A price dated today also reprices the usage already recorded today. */
export const repricesToday = (date: string, today: string) =>
  date.trim() === today;

/** A first price dated before today also prices the usage since that date. */
export const pricesPastUsage = (date: string, today: string) => {
  const v = date.trim();
  return isValidDate(v) && v < today;
};

/** The earliest date a new version may take, and the message for earlier. */
type DateBound = { min: string; tooEarly: string };

/** Disabled versions and later prices start today or later. */
export const todayBound = (today: string): DateBound => ({
  min: today,
  tooEarly: "billing_prices.validation.beforeToday",
});

/**
 * Same rule as add_price_version: the first price of a target (no version
 * yet) may start on the target's first day of usage, so usage recorded before
 * the price was set gets a cost; every other version starts today or later.
 */
export const priceDateBound = (
  target: BillingTarget,
  today: string,
): DateBound => {
  const firstUsage = target.has_versions ? null : target.first_usage_date;
  return firstUsage && firstUsage < today
    ? {
        min: firstUsage,
        tooEarly: "billing_prices.validation.beforeFirstUsage",
      }
    : todayBound(today);
};

export const dateError = (value: string, bound: DateBound) => {
  const v = value.trim();
  if (!v) return "billing_prices.validation.required";
  if (!isValidDate(v)) return "billing_prices.validation.date";
  return v < bound.min ? bound.tooEarly : undefined;
};

/** Fields the current mode uses; the others are neither checked nor sent. */
const priceFields = (values: PriceFormValues): PriceFormField[] =>
  values.mode === "unified"
    ? ["unified"]
    : values.cacheEnabled
      ? ["input", "output", "cacheRead"]
      : ["input", "output"];

export const validatePriceForm = (
  values: PriceFormValues,
  bound: DateBound,
): PriceFormErrors => {
  const errors: PriceFormErrors = {};
  if (!CURRENCY_RE.test(normalizeCurrency(values.currency))) {
    errors.currency = "billing_prices.validation.currency";
  }
  for (const field of priceFields(values)) {
    const error = priceError(values[field] as string);
    if (error) errors[field] = error;
  }
  const date = dateError(values.effectiveFrom, bound);
  if (date) errors.effectiveFrom = date;
  return errors;
};

const RPC_ARG: Record<string, string> = {
  unified: "p_unified",
  input: "p_input",
  output: "p_output",
  cacheRead: "p_cache_read",
};

/**
 * add_price_version arguments. Prices go as text so NUMERIC keeps every
 * digit; fields of the other mode are left out, which the RPC requires.
 */
export const priceVersionPayload = (
  key: BillingTargetKey,
  values: PriceFormValues,
) => {
  const payload: Record<string, unknown> = {
    ...targetParams(key),
    p_effective_from: values.effectiveFrom.trim(),
    p_currency: normalizeCurrency(values.currency),
    p_mode: values.mode,
    p_enabled: true,
  };
  for (const field of priceFields(values)) {
    payload[RPC_ARG[field]] = (values[field] as string).trim();
  }
  return payload;
};

/** A disabled version takes only its date. */
export const disablePricePayload = (key: BillingTargetKey, date: string) => ({
  ...targetParams(key),
  p_effective_from: date.trim(),
  p_enabled: false,
});
