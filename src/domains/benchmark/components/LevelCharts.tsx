import { useTranslation } from "@/foundation/lib/i18n";
import { Section } from "@/foundation/scene/Section";
import { useBenchmarkFormat } from "../hooks/use-benchmark-format";
import {
  hasHollow,
  maxValue,
  speedPoints,
  waitPoints,
} from "../lib/level-chart";
import type { Level } from "../types";
import { LevelChart } from "./LevelChart";

/** Speed, and the wait it costs, over the same concurrencies. */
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
    <div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Section
          title={t("benchmarks.chart.speed")}
          description={t("benchmarks.chart.speedDescription")}
          hint={t("benchmarks.hints.speed")}
          className="min-w-0"
        >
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
        <Section
          title={t("benchmarks.chart.wait")}
          description={t("benchmarks.chart.waitDescription")}
          hint={t("benchmarks.hints.wait")}
          className="min-w-0"
        >
          <LevelChart
            points={waits}
            label={t("benchmarks.chart.wait")}
            turningPoint={turningPoint}
            axisText={(value) => format.axisDuration(value, longestWait)}
            valueText={format.duration}
          />
        </Section>
      </div>
      {hasHollow(speeds) && (
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          {t("benchmarks.chart.hollow")}
        </p>
      )}
    </div>
  );
}
