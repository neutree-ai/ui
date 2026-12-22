import { BarChart3, LineChart as LineChartIcon } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatTick } from "@/domains/model-usage/lib/model-usage-display-date";
import { Loader } from "@/foundation/components/Loader";
import { useTranslation } from "@/foundation/lib/i18n";
import {
  CHART_CATEGORY_COUNT,
  CHART_CATEGORY_TOKENS,
  CHART_SERIES_SEPARATOR,
  type ChartMark,
  chartCategoryMark,
  chartMarkStyle,
  chartMoreMark,
} from "@/foundation/role/chart-palette";
import { formatTokens } from "@/foundation/role/unit";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";
import { NameWithType } from "@/pages/model-usage/components/NameWithType";
import {
  dayTotal,
  isOtherSeries,
  OTHER_SERIES_KEY,
  type TrendMetric,
  type UsageSeries,
} from "@/pages/model-usage/lib/usage-series";

/** The most days whose stacked segments keep a separator line. */
const MAX_SEPARATED_BARS = 92;

const CHART_MARGIN = { top: 4, right: 8, bottom: 0, left: 4 };

// SVG marks cannot paint a CSS background-image, so the Gold / Violet extension
// slots are drawn as an SVG <pattern>. Past those eight identities the chart
// collapses to the solid neutral "more" bucket rather than recycling a hue.
const MAX_SVG_MARKS = CHART_CATEGORY_COUNT;
const STRIPE_PATTERN_PREFIX = "usage-chart-stripes";
const SOFT_STRIPE_PATTERN_PREFIX = "usage-chart-stripes-soft";

const stripeFill = (mark: ChartMark, soft = false) =>
  mark.pattern === "stripes" && !mark.isMore
    ? `url(#${soft ? SOFT_STRIPE_PATTERN_PREFIX : STRIPE_PATTERN_PREFIX}-${
        mark.paletteIndex + 1
      })`
    : mark.color;

// Prompt vs completion are two parts of one metric, so they share the series
// hue two steps apart: the base step reads as "prompt", the softened step as
// "completion". Mixing toward the card color keeps it legible in both themes.
const soften = (color: string) =>
  `color-mix(in srgb, ${color} 45%, var(--nt-fill-neutral-white))`;

/** Stripe pass for the SVG charts, one pattern per categorical step. */
const StripePatterns = ({ soft = false }: { soft?: boolean }) => (
  <defs>
    {CHART_CATEGORY_TOKENS.map((token, index) => (
      <pattern
        key={token}
        id={`${soft ? SOFT_STRIPE_PATTERN_PREFIX : STRIPE_PATTERN_PREFIX}-${
          index + 1
        }`}
        width={6}
        height={6}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width={6} height={6} fill={soft ? soften(token) : token} />
        <line
          x1={0}
          y1={0}
          x2={0}
          y2={6}
          stroke="var(--nt-fill-neutral-white)"
          strokeWidth={2}
        />
      </pattern>
    ))}
  </defs>
);

// One series' identity mark — used by both charts, so the key that is blue in the
// trend is blue in the single-day bars too. "Other" is always the neutral mark.
function seriesMark(series: UsageSeries[], key: string): ChartMark {
  const index = series.findIndex((s) => s.key === key);
  if (isOtherSeries(key) || index < 0) return chartMoreMark();
  if (index >= MAX_SVG_MARKS) return chartMoreMark();
  return chartCategoryMark(index);
}

// The category axis has no ellipsis of its own — a long key name would run into
// its neighbours, so shorten it and leave the full name to the tooltip.
export const shortLabel = (value: string, max = 8) =>
  value.length > max ? `${value.slice(0, max)}…` : value;

const TREND_TITLE_KEYS: Record<TrendMetric, string> = {
  tokens: "model_usage.daily.titleByGroup",
  requests: "model_usage.daily.titleRequestsByGroup",
};

const formatMetric = (metric: TrendMetric, value: number) =>
  metric === "requests" ? value.toLocaleString() : formatTokens(value);

// Recharts paints the trend hover highlight itself, and its default is a
// hardcoded opaque `#ccc` that ignores the theme: a heavy grey slab on the card
// in light mode, a glaring one in dark mode. The single-day distribution below
// and the AI trace chart both hand it `hsl(var(--muted))`; the line view gets a
// stroke from the design system's neutral guide ramp instead, because
// `--border` is nearly invisible on the white card and `--muted-foreground` is
// as loud as the data itself.
const trendCursor = (chartType: "line" | "bar") =>
  chartType === "bar"
    ? { fill: "hsl(var(--muted))" }
    : { stroke: "var(--nt-stroke-neutral-trans-3)" };

type DayCategory = UsageSeries & {
  label: string;
  promptFill: string;
  completionFill: string;
  promptMark: ChartMark;
  completionMark: ChartMark;
};

type TooltipPayload = {
  dataKey?: string | number;
  value?: number;
  color?: string;
  payload?: DayCategory;
};

/** A trend series at the hovered day, which is `payload`. */
type TrendPayload = Omit<TooltipPayload, "payload"> & {
  payload?: Readonly<Record<string, unknown>>;
};

export const TrendTooltip = ({
  active,
  payload,
  label,
  meta,
  metric = "tokens",
  format,
  overlapping = false,
}: {
  active?: boolean;
  payload?: TrendPayload[];
  label?: string;
  meta: Map<string, UsageSeries>;
  metric?: TrendMetric;
  /** Some series count the same usage as others; see UsageChart. */
  overlapping?: boolean;
  /** Formats values that are not the metric's, such as amounts. */
  format?: (value: number) => string;
}) => {
  const { t } = useTranslation();
  const show = format ?? ((value: number) => formatMetric(metric, value));
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => (p.value ?? 0) > 0);
  if (rows.length === 0) return null;
  // "Other" always sits last: it is not a contributor that competes with the
  // individual keys for a rank.
  const ordered = [
    ...rows
      .filter((p) => !isOtherSeries(String(p.dataKey)))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0)),
    ...rows.filter((p) => isOtherSeries(String(p.dataKey))),
  ];
  // The day's total, from the day's data: hiding a line in the legend does
  // not change it. A chart with overlapping series names it the platform
  // total and says why it is not the sum of the rows.
  const total = dayTotal(payload[0]?.payload ?? {}, meta.values());
  return (
    <div className="rounded border bg-popover px-2.5 py-2 text-xs shadow">
      <div className="mb-1 font-medium">{label}</div>
      {ordered.map((p) => {
        const key = String(p.dataKey);
        const series = meta.get(key);
        const name = series?.name ?? key;
        return (
          <div key={key} className="flex items-center gap-1.5 leading-5">
            <span
              className="inline-block size-2 shrink-0 rounded-sm"
              style={{ backgroundColor: p.color }}
            />
            {/* Single line per series: a second line per row doubles the
                tooltip height and pushes it out of the chart card. */}
            <NameWithType
              className="max-w-[220px]"
              kind={series?.kind}
              name={
                <>
                  {name}
                  {series?.description ? (
                    <span className="text-muted-foreground">
                      {" "}
                      · {series.description}
                    </span>
                  ) : null}
                </>
              }
            />
            <span className="ml-auto pl-[18px] font-mono">
              {show(p.value ?? 0)}
            </span>
          </div>
        );
      })}
      <div className="mt-1 border-t pt-1">
        <div className="flex font-medium">
          <span>
            {t(
              overlapping
                ? "model_usage.daily.tooltip.platformTotal"
                : "model_usage.daily.tooltip.total",
            )}
          </span>
          <span className="ml-auto pl-[18px] font-mono">{show(total)}</span>
        </div>
        {overlapping ? (
          // As wide as the rows above, never wider: the note wraps instead.
          <p className="w-0 min-w-full text-[10px] leading-4 text-muted-foreground">
            {t("model_usage.daily.tooltip.overlapNote")}
          </p>
        ) : null}
      </div>
    </div>
  );
};

export const DayTooltip = ({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayload[];
}) => {
  const { t } = useTranslation();
  const category = active ? payload?.[0]?.payload : undefined;
  if (!category) return null;
  const title = category.description
    ? `${category.name} · ${category.description}`
    : category.name;
  return (
    <div className="rounded border bg-popover px-2 py-1 text-xs shadow">
      <div className="font-medium mb-1 max-w-[220px] truncate" title={title}>
        {title}
      </div>
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <span
          className="inline-block size-2 shrink-0 rounded-sm"
          style={chartMarkStyle(category.promptMark)}
        />
        <span>{t("model_usage.promptTokens")}</span>
        <span className="ml-auto font-mono text-foreground">
          {formatTokens(category.prompt)}
        </span>
      </div>
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <span
          className="inline-block size-2 shrink-0 rounded-sm"
          style={chartMarkStyle(category.completionMark)}
        />
        <span>{t("model_usage.completionTokens")}</span>
        <span className="ml-auto font-mono text-foreground">
          {formatTokens(category.completion)}
        </span>
      </div>
      <div className="mt-1 flex border-t pt-1">
        <span>{t("model_usage.daily.tooltip.total")}</span>
        <span className="ml-auto font-mono">
          {formatTokens(category.total)}
        </span>
      </div>
    </div>
  );
};

/** The single-day tooltip of values without a prompt and completion split. */
const DayValueTooltip = ({
  active,
  payload,
  format,
}: {
  active?: boolean;
  payload?: TooltipPayload[];
  format: (value: number) => string;
}) => {
  const category = active ? payload?.[0]?.payload : undefined;
  if (!category) return null;
  return (
    <div className="rounded border bg-popover px-2 py-1 text-xs shadow">
      <div className="font-medium mb-1 max-w-[220px] truncate">
        {category.name}
      </div>
      <div className="font-mono">{format(category.total)}</div>
    </div>
  );
};

/**
 * Values the chart shows in place of the metric: one per series and day, such
 * as amounts of money. A single day then shows one bar per series.
 */
type ChartValues = {
  format: (value: number) => string;
  formatTick: (value: number) => string;
};

export const UsageChart = ({
  series,
  trendData,
  dayCategories,
  isSingleDay,
  seriesLabel,
  chartType,
  onChartTypeChange,
  title: titleOverride,
  hint,
  metric,
  onMetricChange,
  hidden,
  onToggleSeries,
  isLoading,
  backLabel,
  onPickDay,
  onResetRange,
  values,
  controls,
  emptyText,
  overlapping,
}: {
  series: UsageSeries[];
  trendData: Array<Record<string, number | string>>;
  dayCategories: UsageSeries[];
  isSingleDay: boolean;
  /** What each series is, e.g. "Department", for the title. */
  seriesLabel: string;
  chartType: "line" | "bar";
  onChartTypeChange: (chartType: "line" | "bar") => void;
  /** Replaces the trend's title. */
  title?: string;
  /** A note under the title. */
  hint?: string;
  /** What the trend counts. */
  metric: TrendMetric;
  /** Absent when the rows carry no request count (usage by API key). */
  onMetricChange?: (metric: TrendMetric) => void;
  hidden: Set<string>;
  onToggleSeries: (key: string) => void;
  isLoading: boolean;
  backLabel: string;
  onPickDay: (date: string) => void;
  onResetRange: () => void;
  values?: ChartValues;
  /** Further controls beside the chart type. */
  controls?: ReactNode;
  emptyText?: string;
  /**
   * Some series count the same usage as others, such as Teams beside
   * departments: the tooltip then names its total the platform total.
   */
  overlapping?: boolean;
}) => {
  const { t } = useTranslation();
  const meta = useMemo(() => new Map(series.map((s) => [s.key, s])), [series]);
  const dayBars: DayCategory[] = useMemo(
    () =>
      dayCategories.map((category) => {
        const promptMark = seriesMark(series, category.key);
        const completionMark = {
          ...promptMark,
          color: soften(promptMark.color),
        };
        return {
          ...category,
          label:
            category.key === OTHER_SERIES_KEY
              ? t("model_usage.daily.otherAxisLabel", {
                  n: category.hiddenCount ?? 0,
                })
              : shortLabel(category.name),
          promptFill: stripeFill(promptMark),
          completionFill: stripeFill(completionMark, true),
          promptMark,
          completionMark,
        };
      }),
    [dayCategories, series, t],
  );

  const trendMarks = useMemo(
    () => new Map(series.map((s) => [s.key, seriesMark(series, s.key)])),
    [series],
  );

  const titleKey = isSingleDay
    ? "model_usage.daily.titleDayByGroup"
    : TREND_TITLE_KEYS[metric];
  const title = titleOverride ?? t(titleKey, { kind: seriesLabel });

  // Days of the range count as data only when some series has a line.
  const isEmpty = isSingleDay
    ? dayBars.length === 0
    : trendData.length === 0 || series.length === 0;

  // Recharts hands the chart state to onClick; the picked day is activeLabel.
  const handleChartClick = (state: { activeLabel?: string | number }) => {
    const day = typeof state?.activeLabel === "string" ? state.activeLabel : "";
    if (day) onPickDay(day);
  };

  // Axes / tooltip / legend are identical across line and stacked-bar modes, so
  // share them as a keyed child array between the two chart elements (recharts
  // flattens arrays of children when detecting axis/legend components).
  const trendAxes = [
    <CartesianGrid
      key="grid"
      strokeDasharray="3 3"
      vertical={false}
      stroke="hsl(var(--border))"
    />,
    <XAxis
      key="x"
      dataKey="date"
      tickFormatter={formatTick}
      tickLine={false}
      axisLine={false}
      fontSize={11}
      interval="preserveStartEnd"
    />,
    <YAxis
      key="y"
      tickFormatter={(v) =>
        values ? values.formatTick(v) : (formatMetric(metric, v) ?? "")
      }
      tickLine={false}
      axisLine={false}
      fontSize={11}
      width={48}
    />,
    <Tooltip
      key="tip"
      cursor={trendCursor(chartType)}
      content={
        <TrendTooltip
          meta={meta}
          metric={metric}
          format={values?.format}
          overlapping={overlapping}
        />
      }
    />,
    <Legend
      key="legend"
      wrapperStyle={{ fontSize: 11 }}
      onClick={(entry) => onToggleSeries(String(entry.dataKey ?? ""))}
      formatter={(_value, entry) => {
        const key = String(entry?.dataKey ?? "");
        const seriesMeta = meta.get(key);
        const name = seriesMeta?.name ?? key;
        const description = seriesMeta?.description;
        // Only the mark carries the series colour; the name reads as text.
        // Capped and clipped so a long name cannot push the other entries
        // aside; the type tag stays whole and the full text is on the title.
        return (
          <span
            style={{
              cursor: "pointer",
              opacity: hidden.has(key) ? 0.35 : 1,
            }}
          >
            <NameWithType
              className="max-w-[240px] align-middle leading-tight text-foreground"
              kind={seriesMeta?.kind}
              title={description ? `${name} - ${description}` : name}
              name={
                <>
                  {name}
                  {description ? (
                    <span className="ml-1 text-[10px] font-normal">
                      {/* empty-value-ok: text separator before a description */}
                      - {description}
                    </span>
                  ) : null}
                </>
              }
            />
          </span>
        );
      }}
    />,
  ];

  return (
    <Card className="p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-sm font-medium">{title}</span>
          {isSingleDay ? (
            // The range itself is the state; this is the way back that stays
            // visible for someone who only ever looks at the chart.
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-6 px-2 text-xs font-normal"
              onClick={onResetRange}
              title={backLabel}
            >
              {backLabel}
            </Button>
          ) : (
            <span className="text-xs font-normal text-muted-foreground">
              {t("model_usage.daily.clickHint")}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {controls}
          {/* The single-day chart is a distribution across API keys (or
              models), not a trend, so there is nothing to switch. */}
          {/* The single-day chart splits tokens into prompt and completion;
              it has no request view. */}
          {isSingleDay || !onMetricChange ? null : (
            <SegmentedControl
              ariaLabel={t("model_usage.chart.metric")}
              className="flex-nowrap"
              value={metric}
              items={[
                { value: "tokens", label: t("model_usage.chart.tokens") },
                { value: "requests", label: t("model_usage.chart.requests") },
              ]}
              onValueChange={onMetricChange}
            />
          )}
          {isSingleDay ? null : (
            <div className="inline-flex rounded-md border p-0.5">
              <Button
                type="button"
                variant={chartType === "line" ? "secondary" : "ghost"}
                size="sm"
                className="h-7 px-2"
                aria-label={t("model_usage.chart.line")}
                title={t("model_usage.chart.line")}
                onClick={() => onChartTypeChange("line")}
              >
                <LineChartIcon className="size-4" />
              </Button>
              <Button
                type="button"
                variant={chartType === "bar" ? "secondary" : "ghost"}
                size="sm"
                className="h-7 px-2"
                aria-label={t("model_usage.chart.bar")}
                title={t("model_usage.chart.bar")}
                onClick={() => onChartTypeChange("bar")}
              >
                <BarChart3 className="size-4" />
              </Button>
            </div>
          )}
        </div>
      </div>
      {hint && !isSingleDay ? (
        <p className="mb-2 text-xs text-muted-foreground">{hint}</p>
      ) : null}
      <div className="h-[240px]">
        {isLoading && isEmpty ? (
          <div className="flex h-full items-center justify-center">
            <Loader className="w-8 text-muted-foreground" />
          </div>
        ) : isEmpty ? (
          <EmptyState className="flex h-full items-center justify-center">
            {emptyText ?? t("model_usage.empty")}
          </EmptyState>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {isSingleDay ? (
              <BarChart data={dayBars} margin={CHART_MARGIN}>
                <StripePatterns />
                <StripePatterns soft />
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="hsl(var(--border))"
                />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  interval={0}
                />
                <YAxis
                  tickFormatter={(v) =>
                    values ? values.formatTick(v) : (formatTokens(v) ?? "")
                  }
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  width={48}
                />
                <Tooltip
                  cursor={{ fill: "hsl(var(--muted))" }}
                  content={
                    values ? (
                      <DayValueTooltip format={values.format} />
                    ) : (
                      <DayTooltip />
                    )
                  }
                />
                {/* Prompt and completion stack into one bar per category; each
                    Cell paints that category's segment. */}
                <Bar dataKey={values ? "total" : "prompt"} stackId="day">
                  {dayBars.map((category) => (
                    <Cell
                      key={category.key}
                      fill={category.promptFill}
                      stroke={CHART_SERIES_SEPARATOR}
                      strokeWidth={1}
                    />
                  ))}
                </Bar>
                <Bar
                  dataKey={values ? "none" : "completion"}
                  stackId="day"
                  radius={[3, 3, 0, 0]}
                >
                  {dayBars.map((category) => (
                    <Cell
                      key={category.key}
                      fill={category.completionFill}
                      stroke={CHART_SERIES_SEPARATOR}
                      strokeWidth={1}
                    />
                  ))}
                </Bar>
              </BarChart>
            ) : chartType === "bar" ? (
              <BarChart
                data={trendData}
                margin={CHART_MARGIN}
                onClick={handleChartClick}
              >
                <StripePatterns />
                {trendAxes}
                {series.map((s) => {
                  const mark = trendMarks.get(s.key) ?? chartMoreMark();
                  return (
                    <Bar
                      key={s.key}
                      dataKey={s.key}
                      name={s.name}
                      stackId="usage"
                      hide={hidden.has(s.key)}
                      fill={stripeFill(mark)}
                      stroke={CHART_SERIES_SEPARATOR}
                      // Separators would cover bars this narrow.
                      strokeWidth={
                        trendData.length > MAX_SEPARATED_BARS ? 0 : 1
                      }
                      radius={
                        s.key === series[series.length - 1]?.key
                          ? [3, 3, 0, 0]
                          : undefined
                      }
                    />
                  );
                })}
              </BarChart>
            ) : (
              <LineChart
                data={trendData}
                margin={CHART_MARGIN}
                onClick={handleChartClick}
              >
                {trendAxes}
                {series.map((s) => {
                  const mark = trendMarks.get(s.key) ?? chartMoreMark();
                  return (
                    <Line
                      key={s.key}
                      type="monotone"
                      dataKey={s.key}
                      name={s.name}
                      hide={hidden.has(s.key)}
                      stroke={mark.color}
                      // A dashed stroke is the line-renderer's stripe pass: a
                      // repeated colour stays visually distinct from its twin.
                      strokeDasharray={
                        mark.pattern === "stripes" ? "4 2" : undefined
                      }
                      strokeWidth={2}
                      dot={{ r: 2 }}
                      activeDot={{ r: 4 }}
                      connectNulls
                    />
                  );
                })}
              </LineChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  );
};
