import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTranslation } from "@/foundation/lib/i18n";
import { CHART_BRAND } from "@/foundation/role/chart-palette";
import type { ChartPoint } from "../lib/level-chart";

const AXIS = {
  tickLine: false,
  axisLine: false,
  fontSize: 11,
  tick: { fill: "hsl(var(--muted-foreground))" },
} as const;

/** One figure over the concurrencies, which are evenly spaced. */
export function LevelChart({
  points,
  label,
  turningPoint,
  axisText,
  valueText,
}: {
  points: ChartPoint[];
  label: string;
  turningPoint: number | null;
  axisText: (value: number) => string;
  valueText: (value: number) => string;
}) {
  const { t } = useTranslation();

  return (
    <div role="img" aria-label={label} className="h-[260px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={points}
          margin={{ top: 24, right: 20, bottom: 20, left: 0 }}
        >
          <CartesianGrid
            vertical={false}
            strokeDasharray="3 3"
            className="stroke-border"
          />
          <XAxis
            {...AXIS}
            dataKey="concurrency"
            interval={0}
            padding={{ left: 16, right: 16 }}
            label={{
              value: t("benchmarks.fields.concurrency"),
              position: "insideBottom",
              offset: -12,
              fontSize: 11,
              fill: "hsl(var(--muted-foreground))",
            }}
          />
          <YAxis
            {...AXIS}
            domain={[0, "auto"]}
            tickFormatter={axisText}
            width={76}
          />
          {turningPoint != null && (
            <ReferenceLine
              x={String(turningPoint)}
              stroke="hsl(var(--muted-foreground))"
              strokeDasharray="4 4"
              label={{
                value: t("benchmarks.chart.turningPoint"),
                position: "top",
                fontSize: 11,
                fill: "hsl(var(--foreground))",
              }}
            />
          )}
          <Tooltip
            cursor={{ stroke: "hsl(var(--border))" }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as ChartPoint | undefined;
              if (!active || point?.value == null) return null;
              return (
                <div className="rounded border bg-popover px-2 py-1 text-xs shadow">
                  <div className="font-medium">{valueText(point.value)}</div>
                  <div className="text-muted-foreground">
                    {t("benchmarks.values.concurrency", {
                      value: point.concurrency,
                    })}
                  </div>
                </div>
              );
            }}
          />
          <Line
            dataKey="value"
            stroke={CHART_BRAND}
            strokeWidth={2}
            isAnimationActive={false}
            dot={<LevelDot />}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Hollow for a level that does not count; recharts passes the position. */
const LevelDot = ({
  cx,
  cy,
  payload,
}: {
  cx?: number;
  cy?: number | null;
  payload?: ChartPoint;
}) =>
  payload?.value == null ? null : (
    <circle
      cx={cx}
      cy={cy ?? undefined}
      r={4.5}
      stroke={CHART_BRAND}
      strokeWidth={2}
      fill={payload.hollow ? "hsl(var(--card))" : CHART_BRAND}
    />
  );
