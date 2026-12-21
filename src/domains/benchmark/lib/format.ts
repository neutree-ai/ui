import type { TFunction } from "i18next";
import type { Sentence, SentenceValues } from "./conclusion";

const round = (value: number, step: number) => Math.round(value / step) * step;

/** Two or three leading digits, for a figure a sentence calls "about". */
const roughly = (value: number): number => {
  if (value >= 1000) return round(value, 100);
  if (value >= 100) return round(value, 10);
  return value >= 10 ? Math.round(value) : round(value, 0.1);
};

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

  const sentence = ({ key, values }: Sentence) => {
    const about = (value: number) => number(roughly(value), 1);
    const formats: Record<keyof SentenceValues, (value: number) => string> = {
      concurrency: number,
      speed: about,
      wait: duration,
      higher: number,
      higherWait: duration,
      finished: number,
      requests: number,
      failedRatio: share,
    };
    return t(
      key,
      Object.fromEntries(
        Object.entries(values).map(([name, value]) => [
          name,
          formats[name as keyof SentenceValues](value),
        ]),
      ),
    );
  };

  return {
    number: (value: number, digits = 0) => number(value, digits),
    duration,
    /** One unit for a whole axis: the unit of its largest value. */
    axisDuration: (ms: number, max: number) =>
      max < 1000
        ? milliseconds(ms)
        : t("benchmarks.values.seconds", { value: number(ms / 1000, 2) }),
    speed,
    share,
    sentence,
  };
};

export type BenchmarkFormat = ReturnType<typeof benchmarkFormat>;
