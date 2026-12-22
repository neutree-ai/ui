import type { TFunction } from "i18next";

/** A share in percent, never 0 or 100 unless it is exactly that. */
const sharePercent = (ratio: number): number => {
  const percent = Math.round(ratio * 1000) / 10;
  if (percent === 100 && ratio < 1) return 99.9;
  if (percent === 0 && ratio > 0) return 0.1;
  return percent;
};

/** Texts for the figures of a benchmark. */
export const benchmarkFormat = (t: TFunction, locale?: string) => {
  const number = (value: number, maximumFractionDigits = 0) =>
    value.toLocaleString(locale, { maximumFractionDigits });

  const milliseconds = (ms: number) =>
    t("benchmarks.values.milliseconds", { value: number(ms, ms < 10 ? 1 : 0) });
  const seconds = (ms: number) =>
    t("benchmarks.values.seconds", { value: number(ms / 1000, 1) });
  const duration = (ms: number) =>
    Math.round(ms) < 1000 ? milliseconds(ms) : seconds(ms);

  const speed = (value: number) => number(value, value < 100 ? 1 : 0);
  const share = (ratio: number) => `${number(sharePercent(ratio), 1)}%`;

  return {
    number: (value: number, digits = 0) => number(value, digits),
    duration,
    /** Milliseconds as a bare number, for a column that names the unit. */
    ms: (ms: number) => number(ms, ms < 10 ? 1 : 0),
    /** One unit for a whole axis: the unit of its largest value. */
    axisDuration: (ms: number, max: number) =>
      max < 1000
        ? milliseconds(ms)
        : t("benchmarks.values.seconds", { value: number(ms / 1000, 2) }),
    speed,
    share,
  };
};

export type BenchmarkFormat = ReturnType<typeof benchmarkFormat>;
