import { translateApiErrorOr } from "@/foundation/scene/api-error-code";

// Codes raised by the billing RPCs (migration billing_config) and the cost
// routes. The server hint names RPC arguments, so it is never shown.
const BILLING_ERROR_KEYS: Readonly<Record<string, string>> = {
  "10350": "billing_prices.errors.permission",
  "10351": "billing_prices.errors.notMetered",
  "10352": "billing_prices.errors.modeMismatch",
  "10353": "billing_prices.errors.negativePrice",
  "10354": "billing_prices.errors.currency",
  "10355": "billing_prices.errors.target",
  "10356": "billing_prices.errors.missingField",
  // The cost routes (api-server); their hint names query parameters.
  "10357": "billing_cost.errors.badQuery",
  "10358": "billing_cost.errors.queryFailed",
  // add_price_version: the effective date is before its bound.
  "10359": "billing_prices.errors.effectiveDate",
};

type Translate = (key: string, options?: Record<string, unknown>) => string;

export const billingErrorMessage = (
  t: Translate,
  error: unknown,
  fallbackKey: string,
): string => translateApiErrorOr(t, error, BILLING_ERROR_KEYS, fallbackKey);
