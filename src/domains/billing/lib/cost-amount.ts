const DECIMAL_RE = /^(\d+)(?:\.(\d+))?$/;

/** An amount as shown: two decimals, or `<0.01` for a positive amount below a cent. */
type AmountView = {
  text: string;
  /** The full amount, for the tooltip of `<0.01`; null otherwise. */
  exact: string | null;
};

/** The server's decimal without trailing zeros, e.g. "0.00012300" → "0.000123". */
const exactAmount = (value: string): string =>
  value.includes(".") ? value.replace(/\.?0+$/, "") : value;

/**
 * Rounds a non-negative decimal string half away from zero to two decimals,
 * on the digits, so no float error moves a cent. Grouped as en-US.
 */
export const roundAmount = (value: string): string => {
  const match = DECIMAL_RE.exec(value.trim());
  if (!match) return value;
  const [, whole, fraction = ""] = match;
  let cents =
    BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2));
  if ((fraction[2] ?? "0") >= "5") cents += 1n;
  const units = (cents / 100n).toLocaleString("en-US");
  return `${units}.${(cents % 100n).toString().padStart(2, "0")}`;
};

const isBelowCent = (value: string): boolean => {
  const match = DECIMAL_RE.exec(value.trim());
  if (!match) return false;
  const [, whole, fraction = ""] = match;
  return (
    BigInt(whole) === 0n &&
    fraction.slice(0, 2) === "00" &&
    /[1-9]/.test(fraction)
  );
};

export const amountView = (value: string): AmountView =>
  isBelowCent(value)
    ? { text: "<0.01", exact: exactAmount(value) }
    : { text: roundAmount(value), exact: null };

/** The currencies of some amounts, in a fixed order so columns do not move. */
export const currenciesOf = (
  ...amounts: readonly Record<string, string>[]
): string[] => [...new Set(amounts.flatMap((a) => Object.keys(a)))].sort();

/** A charted amount, which is a float: as `amountView` reads the decimal. */
export const formatChartAmount = (value: number): string =>
  amountView(value.toFixed(8)).text;

const axisAmount = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumSignificantDigits: 3,
});

/** An axis tick of amounts, short enough for the axis. */
export const formatAmountTick = (value: number): string =>
  axisAmount.format(value);
