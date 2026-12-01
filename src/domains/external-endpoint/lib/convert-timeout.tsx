export type TimeoutUnit = "s" | "min";

export function msToDisplayValue(ms: number, unit: TimeoutUnit): number {
  if (unit === "min") return ms / 60000;
  return ms / 1000;
}

export function displayValueToMs(value: number, unit: TimeoutUnit): number {
  const ms = unit === "min" ? value * 60000 : value * 1000;
  return Math.round(ms);
}

export const DEFAULT_TIMEOUT_MS = 300000;

/** The gateway's read_timeout upper bound (2^31 - 2). */
const MAX_TIMEOUT_MS = 2147483646;

/** nil means "use the default"; a set value must be within 1..MAX_TIMEOUT_MS. */
export function getTimeoutError(
  ms: number | null | undefined,
): { key: string; values?: { value: string } } | null {
  if (ms == null) return null;
  if (!(ms >= 1)) return { key: "external_endpoints.validation.timeout_min" };
  if (ms > MAX_TIMEOUT_MS)
    return {
      key: "external_endpoints.validation.timeout_max",
      values: { value: String(Math.floor(MAX_TIMEOUT_MS / 1000)) },
    };
  return null;
}

export function formatTimeout(
  ms: number | null | undefined,
  defaultLabel: string,
): string {
  // The gateway runs nil and non-positive values with its default timeout.
  if (ms == null || ms <= 0) return defaultLabel;
  if (ms % 60000 === 0) return `${ms / 60000}min`;
  return `${ms / 1000}s`;
}
