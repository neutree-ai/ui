import { getApiErrorCode } from "@/foundation/scene/api-error-code";
import { getErrorMessage } from "@/foundation/scene/error-message";

// Codes raised by the billing RPCs (migration billing_config). The server
// hint names RPC arguments, so it is never shown.
const BILLING_ERROR_KEYS: Readonly<Record<string, string>> = {
  "10350": "billing_prices.errors.permission",
  "10351": "billing_prices.errors.notMetered",
  "10352": "billing_prices.errors.modeMismatch",
  "10353": "billing_prices.errors.negativePrice",
  "10354": "billing_prices.errors.currency",
  "10355": "billing_prices.errors.target",
  "10356": "billing_prices.errors.missingField",
  "10359": "billing_prices.errors.effectiveDate",
};

type Translate = (key: string) => string;

export const billingErrorMessage = (
  t: Translate,
  error: unknown,
  fallbackKey: string,
): string => {
  const code = getApiErrorCode(error);
  return code && code in BILLING_ERROR_KEYS
    ? t(BILLING_ERROR_KEYS[code])
    : getErrorMessage(error, t(fallbackKey));
};
