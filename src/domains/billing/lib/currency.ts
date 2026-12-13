import {
  type IStorage,
  LocalStorageAdapter,
} from "@/foundation/scene/column-visibility-storage";

/** ISO 4217 codes offered as suggestions; any other three-letter code can be typed. */
export const COMMON_CURRENCIES = [
  { code: "CNY", nameKey: "billing_prices.currencies.CNY" },
  { code: "USD", nameKey: "billing_prices.currencies.USD" },
  { code: "EUR", nameKey: "billing_prices.currencies.EUR" },
  { code: "HKD", nameKey: "billing_prices.currencies.HKD" },
  { code: "JPY", nameKey: "billing_prices.currencies.JPY" },
  { code: "GBP", nameKey: "billing_prices.currencies.GBP" },
  { code: "SGD", nameKey: "billing_prices.currencies.SGD" },
  { code: "KRW", nameKey: "billing_prices.currencies.KRW" },
  { code: "AUD", nameKey: "billing_prices.currencies.AUD" },
  { code: "CAD", nameKey: "billing_prices.currencies.CAD" },
] as const;

const STORAGE_KEY = "neutree_billing_last_currency";

/** A three-letter ISO 4217 code, after normalizeCurrency. */
export const CURRENCY_RE = /^[A-Z]{3}$/;

export const normalizeCurrency = (value: string) => value.trim().toUpperCase();

type LastCurrencies = Record<string, string>;

const readAll = (storage: IStorage): LastCurrencies => {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as LastCurrencies)
      : {};
  } catch {
    return {};
  }
};

/** The currency last saved in this workspace, or null when none is remembered. */
export const readLastCurrency = (
  workspace: string,
  storage: IStorage = new LocalStorageAdapter(),
): string | null => {
  const value = readAll(storage)[workspace];
  return typeof value === "string" && CURRENCY_RE.test(value) ? value : null;
};

/** Remembers the currency per workspace, so another workspace is not pre-filled with it. */
export const rememberCurrency = (
  workspace: string,
  currency: string,
  storage: IStorage = new LocalStorageAdapter(),
): void => {
  if (!CURRENCY_RE.test(currency)) return;
  try {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...readAll(storage), [workspace]: currency }),
    );
  } catch {
    // A full or blocked storage only loses the convenience.
  }
};
