const compactFormatter = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 2,
});

/** Format a token count with compact notation (K, M, B). */
export const formatTokens = (
  value: number | null | undefined,
): string | null => {
  if (value == null) return null;
  return compactFormatter.format(value);
};

export const formatToDecimal = (
  num: string | number | undefined | null,
  precision = 1,
): string | null => {
  const n = num == null || num === "" ? Number.NaN : Number(num);
  return Number.isNaN(n) ? null : n.toFixed(precision);
};

/** A 0-1 ratio as a percentage (`0.2368` -> `23.7%`); null when missing. */
export const formatRatio = (
  ratio: number | null | undefined,
  precision = 1,
): string | null =>
  ratio == null || !Number.isFinite(ratio)
    ? null
    : `${(ratio * 100).toFixed(precision)}%`;

const BYTE_UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];

/** Format a raw byte count in binary units. Returns null for a missing value —
 * callers decide how to say "unknown", which is not the same as "0 B". */
export const formatBytes = (
  value: number | null | undefined,
  precision = 1,
): string | null => {
  if (value == null || Number.isNaN(value)) return null;

  let size = value;
  let unit = 0;

  while (size >= 1024 && unit < BYTE_UNITS.length - 1) {
    size /= 1024;
    unit += 1;
  }

  // Bytes are whole things; a fractional one reads as a rounding artefact.
  const digits = unit === 0 ? 0 : precision;

  return `${size.toFixed(digits)} ${BYTE_UNITS[unit]}`;
};

const BYTES_PER_MIB = 1024 ** 2;
export const BYTES_PER_GIB = 1024 ** 3;

/** Bytes in a decimal GB figure, such as a model catalog's `vram_minimum_gb`. */
export const decimalGbToBytes = (gb: number): number => gb * 1e9;

/** Bytes in a MiB figure, such as a device's `memory_mib`. */
export const mibToBytes = (mib: number): number => mib * BYTES_PER_MIB;

/** Format a memory size in GiB, or in MiB when it is smaller than 1 GiB. Unlike
 * `formatBytes`, it stays in GiB above 1 TiB so memory figures compare directly. */
export const formatMemoryBytes = (bytes: number): string => {
  const mib = formatToDecimal(bytes / BYTES_PER_MIB);
  return Number(mib) < 1024
    ? `${mib} MiB`
    : `${formatToDecimal(bytes / BYTES_PER_GIB)} GiB`;
};

export const formatMiBAsGiBValue = (
  valueMiB: string | number | undefined | null,
  precision = 1,
): string | null => {
  if (valueMiB == null || valueMiB === "") return null;
  return formatToDecimal(Number(valueMiB) / 1024, precision);
};

export const formatMiBAsGiB = (
  valueMiB: string | number | undefined | null,
  precision = 1,
): string | null => {
  const valueGiB = formatMiBAsGiBValue(valueMiB, precision);
  return valueGiB === null ? null : `${valueGiB} GiB`;
};
