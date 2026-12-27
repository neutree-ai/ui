export const isValidIPAddress = (ip: string): boolean => {
  const ipRegex =
    /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
  return ipRegex.test(ip);
};

export const isValidPath = (path: string): boolean => {
  // Check if it's a valid Unix/Linux path
  const pathRegex = /^\/[a-zA-Z0-9._/-]*$/;
  return pathRegex.test(path) && path.length > 0;
};

export const isNfsProtocol = (url: string): boolean =>
  /^nfs:\/\//i.test(url.trim());

/**
 * Validate a Kubernetes storage quantity string (e.g., "10Gi", "100Mi", "500").
 */
export const isValidStorageQuantity = (value: string): boolean => {
  const storageRegex = /^\d+(\.\d+)?(Ki|Mi|Gi|Ti|Pi|Ei|K|M|G|T|P|E)?$/;
  return storageRegex.test(value);
};

/** A resource name: lowercase letters, digits, "-" and ".", alphanumeric at both ends. */
export const RESOURCE_NAME_PATTERN = /^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/;

export const isValidResourceName = (name: string): boolean =>
  RESOURCE_NAME_PATTERN.test(name);

/** Form rules for a text field that must not be blank; whitespace alone is blank. */
export const requiredText = (message: string) => ({
  validate: (value: string | null | undefined) =>
    Boolean(value?.trim()) || message,
});

/** An http(s) URL with a host, or why the value is not one. */
export function parseHttpUrl(
  value: string,
): URL | "scheme" | "invalid" | "host" {
  if (!/^https?:\/\//i.test(value)) return "scheme";
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return "invalid";
  }
  return parsed.host ? parsed : "host";
}

/** Blank, or a whole number (digits only) from `min` to `max`. */
export const isBlankOrWholeNumber = (
  value: string,
  { min = 0, max = Number.POSITIVE_INFINITY } = {},
): boolean => {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (!/^\d+$/.test(trimmed)) return false;
  const number = Number(trimmed);
  return number >= min && number <= max;
};

const PEM_CERTIFICATE_MARKER = "-----BEGIN CERTIFICATE-----";

/** Empty is fine (system trust store); otherwise it must hold a PEM certificate. */
export const isPemBundleOrEmpty = (value: string | null | undefined): boolean =>
  !value?.trim() || value.includes(PEM_CERTIFICATE_MARKER);
