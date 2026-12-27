import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTranslation } from "@/foundation/lib/i18n";
import { CHART_BRAND } from "@/foundation/role/chart-palette";
import { formatTokens } from "@/foundation/role/unit";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { type HistogramBar, histogramBars } from "../lib/dataset";
import type { LengthHistogram } from "../types";

/** How many requests fall into each length bin. */
export function LengthHistogramChart({
  histogram,
  label,
}: {
  histogram: LengthHistogram | null | undefined;
  label: string;
}) {
  const { t, i18n } = useTranslation();
  const bars = histogramBars(histogram);
  if (!bars.length)
    return <EmptyState>{t("datasets.lengths.noChart")}</EmptyState>;

  const number = (value: number) =>
    Math.round(value).toLocaleString(i18n.resolvedLanguage);

  return (
    <div role="img" aria-label={label} className="h-[200px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={bars} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid
            vertical={false}
            strokeDasharray="3 3"
            className="stroke-border"
          />
          <XAxis
            dataKey="from"
            tickFormatter={(value: number) => formatTokens(value) ?? ""}
            tickLine={false}
            axisLine={false}
            fontSize={11}
            minTickGap={16}
          />
          <YAxis
            tickFormatter={number}
            tickLine={false}
            axisLine={false}
            fontSize={11}
            width={44}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: "hsl(var(--muted))" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const { from, to, count } = payload[0].payload as HistogramBar;
              return (
                <div className="rounded border bg-popover px-2 py-1 text-xs shadow">
                  <div className="font-medium">
                    {from === to
                      ? t("datasets.values.tokens", {
                          count: from,
                          value: number(from),
                        })
                      : t("datasets.lengths.bin", {
                          from: number(from),
                          to: number(to),
                        })}
                  </div>
                  <div className="text-muted-foreground">
                    {t("datasets.values.requests", {
                      count,
                      value: number(count),
                    })}
                  </div>
                </div>
              );
            }}
          />
          <Bar
            dataKey="count"
            fill={CHART_BRAND}
            radius={[3, 3, 0, 0]}
            maxBarSize={48}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
