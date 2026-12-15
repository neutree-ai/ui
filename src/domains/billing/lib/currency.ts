/** ISO 4217 codes offered as suggestions, by code; any other three-letter code can be typed. */
export const COMMON_CURRENCIES = [
  { code: "AUD", nameKey: "billing_prices.currencies.AUD" },
  { code: "CAD", nameKey: "billing_prices.currencies.CAD" },
  { code: "CNY", nameKey: "billing_prices.currencies.CNY" },
  { code: "EUR", nameKey: "billing_prices.currencies.EUR" },
  { code: "GBP", nameKey: "billing_prices.currencies.GBP" },
  { code: "HKD", nameKey: "billing_prices.currencies.HKD" },
  { code: "JPY", nameKey: "billing_prices.currencies.JPY" },
  { code: "KRW", nameKey: "billing_prices.currencies.KRW" },
  { code: "SGD", nameKey: "billing_prices.currencies.SGD" },
  { code: "USD", nameKey: "billing_prices.currencies.USD" },
] as const;

/** A three-letter ISO 4217 code, after normalizeCurrency. */
export const CURRENCY_RE = /^[A-Z]{3}$/;

export const normalizeCurrency = (value: string) => value.trim().toUpperCase();
