import { useTranslation } from "@/foundation/lib/i18n";
import { Section } from "@/foundation/scene/Section";
import { useBenchmarkFormat } from "../hooks/use-benchmark-format";
import { maxValue, speedPoints, waitPoints } from "../lib/level-chart";
import type { Level } from "../types";
import { LevelChart } from "./LevelChart";

/** Output throughput and TTFT P50 over the same concurrencies. */
export function LevelCharts({
  levels,
  turningPoint,
}: {
  levels: Level[];
  turningPoint: number | null;
}) {
  const { t } = useTranslation();
  const format = useBenchmarkFormat();
  const speeds = speedPoints(levels);
  const waits = waitPoints(levels);
  const longestWait = maxValue(waits);

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Section title={t("benchmarks.chart.speed")} className="min-w-0">
        <LevelChart
          points={speeds}
          label={t("benchmarks.chart.speed")}
          turningPoint={turningPoint}
          axisText={format.speed}
          valueText={(value) =>
            t("benchmarks.values.speed", { value: format.speed(value) })
          }
        />
      </Section>
      <Section title={t("benchmarks.chart.wait")} className="min-w-0">
        <LevelChart
          points={waits}
          label={t("benchmarks.chart.wait")}
          turningPoint={turningPoint}
          axisText={(value) => format.axisDuration(value, longestWait)}
          valueText={format.duration}
        />
      </Section>
    </div>
  );
}
