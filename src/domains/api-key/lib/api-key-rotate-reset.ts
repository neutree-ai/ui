import { translateApiErrorOr } from "@/foundation/scene/api-error-code";

// Codes of rotate_api_key and reset_api_key_quota; 42501 also covers a key
// that no longer exists, since the RPCs do not tell the two apart.
const ROTATE_RESET_ERROR_KEYS: Readonly<Record<string, string>> = {
  "42501": "api_keys.keyActions.errors.permission",
  "10335": "api_keys.keyActions.errors.deleting",
  "10336": "api_keys.keyActions.errors.expired",
  "10337": "api_keys.keyActions.errors.noModelLimit",
  "10338": "api_keys.keyActions.errors.noQuota",
};

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** A readable message for a failed rotation or quota reset. */
export const rotateResetErrorMessage = (
  t: Translate,
  cause: unknown,
  fallbackKey: string,
): string =>
  translateApiErrorOr(t, cause, ROTATE_RESET_ERROR_KEYS, fallbackKey);

/** The new secret returned by rotate_api_key, or null when the response has none. */
export const rotatedKeySecret = (data: unknown): string | null =>
  typeof data === "string" && data ? data : null;
