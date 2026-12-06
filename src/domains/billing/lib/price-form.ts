import { targetParams } from "@/domains/billing/lib/billing-rpc";
import type {
  BillingTarget,
  BillingTargetKey,
  PriceMode,
} from "@/domains/billing/types";
import { addDays, isValidDate } from "./billing-date";
import { formatPrice } from "./billing-display";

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
const CURRENCY_RE = /^[A-Z]{3}$/;

const text = (value: number | null) => formatPrice(value) ?? "";

/**
 * Opens on the price in force, or on a blank unified price. The currency has
 * no default: it is the target's own, else the one last saved in the
 * workspace, else empty and the user must choose. A new price starts
 * tomorrow, so usage already recorded today keeps the price it had.
 */
export const initialPriceForm = (
  target: BillingTarget,
  today: string,
  lastCurrency: string | null = null,
): PriceFormValues => ({
  mode: target.mode ?? "unified",
  currency: target.currency ?? lastCurrency ?? "",
  unified: text(target.unified),
  input: text(target.input),
  output: text(target.output),
  cacheEnabled: target.cache_read != null,
  cacheRead: text(target.cache_read),
  effectiveFrom: addDays(today, 1),
});

const normalizeCurrency = (value: string) => value.trim().toUpperCase();

const priceError = (value: string) => {
  const v = value.trim();
  if (!v) return "billing_prices.validation.required";
  return PRICE_RE.test(v) ? undefined : "billing_prices.validation.price";
};

/** A price dated today also reprices the usage already recorded today. */
export const repricesToday = (date: string, today: string) =>
  date.trim() === today;

export const dateError = (value: string) => {
  const v = value.trim();
  if (!v) return "billing_prices.validation.required";
  return isValidDate(v) ? undefined : "billing_prices.validation.date";
};

/** Fields the current mode uses; the others are neither checked nor sent. */
const priceFields = (values: PriceFormValues): PriceFormField[] =>
  values.mode === "unified"
    ? ["unified"]
    : values.cacheEnabled
      ? ["input", "output", "cacheRead"]
      : ["input", "output"];

export const validatePriceForm = (values: PriceFormValues): PriceFormErrors => {
  const errors: PriceFormErrors = {};
  if (!CURRENCY_RE.test(normalizeCurrency(values.currency))) {
    errors.currency = "billing_prices.validation.currency";
  }
  for (const field of priceFields(values)) {
    const error = priceError(values[field] as string);
    if (error) errors[field] = error;
  }
  const date = dateError(values.effectiveFrom);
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
