import type { ReactNode } from "react";
import { useTranslation } from "@/foundation/lib/i18n";
import { InfoHint } from "@/foundation/scene/InfoHint";
import { Section } from "@/foundation/scene/Section";
import { useBenchmarkFormat } from "../hooks/use-benchmark-format";
import type { BenchmarkSummary as Summary } from "../lib/summary";
import { Figure } from "./Figure";

/** Peak throughput and the turning point, first on the page. */
export function BenchmarkSummary({ summary }: { summary: Summary }) {
  const { t } = useTranslation();
  const format = useBenchmarkFormat();

  return (
    <Section>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Headline label={t("benchmarks.summary.peak")}>
          <Figure
            value={summary.peak}
            format={(value) =>
              t("benchmarks.values.speed", { value: format.speed(value) })
            }
          />
        </Headline>
        <Headline
          label={t("benchmarks.summary.turningPoint")}
          hint={t("benchmarks.hints.turningPoint")}
        >
          {/* "≥" when the highest level was still gaining throughput. */}
          <Figure
            value={summary.turningPoint ?? summary.risingUntil}
            format={(value) =>
              t(
                summary.turningPoint === null
                  ? "benchmarks.values.concurrencyAtLeast"
                  : "benchmarks.values.concurrency",
                { value: format.number(value) },
              )
            }
          />
        </Headline>
        <Headline label={t("benchmarks.summary.turningTtft")}>
          <Figure value={summary.turningTtft} format={format.duration} />
        </Headline>
      </div>
      {summary.excluded.length > 0 && (
        <p className="mt-4 text-sm leading-6 text-muted-foreground">
          {t("benchmarks.summary.excluded", {
            value: summary.excluded.map(format.number).join(", "),
          })}
        </p>
      )}
    </Section>
  );
}

const Headline = ({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) => (
  <div className="min-w-0">
    <div className="flex items-center gap-1 text-xs font-medium leading-5 text-muted-foreground">
      {label}
      {hint && <InfoHint label={hint} />}
    </div>
    <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
      {children}
    </div>
  </div>
);
