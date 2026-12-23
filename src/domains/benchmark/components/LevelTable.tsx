import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { ErrorDetail } from "@/foundation/scene/ErrorDetail";
import { InfoHint } from "@/foundation/scene/InfoHint";
import { Section } from "@/foundation/scene/Section";
import { useBenchmarkFormat } from "../hooks/use-benchmark-format";
import {
  cacheHit,
  errorText,
  finishedRequests,
  hasTooManyFailures,
  isTurningLevel,
  levelOutcome,
  successRatio,
} from "../lib/levels";
import type { LatencyStats, Level, LevelError } from "../types";
import { Figure } from "./Figure";

const TONE = {
  muted: "text-muted-foreground",
  notice: "text-[var(--nt-fill-notice-base)]",
  serious: "text-[var(--nt-fill-serious-base)]",
};

const STATS: [keyof LatencyStats, string][] = [
  ["mean", "benchmarks.stats.mean"],
  ["p50", "benchmarks.stats.p50"],
  ["p90", "benchmarks.stats.p90"],
  ["p99", "benchmarks.stats.p99"],
];

// The concurrency and the success rate, with its error, stay in view while
// the table scrolls sideways. Their edge is a shadow: a border of a collapsed
// table stays behind when the cell sticks.
const STICKY =
  "sticky left-0 z-10 bg-card [box-shadow:inset_-1px_0_0_hsl(var(--border))]";
const STICKY_END =
  "sticky right-0 z-10 bg-card pl-4 [box-shadow:inset_1px_0_0_hsl(var(--border))]";
const GROUP_START = "border-l border-border pl-4";
const NUMBER = "text-right";
// The two figures the summary is read from.
const KEY_FIGURE = "font-semibold";
// The row of the turning point. A fixed cell is opaque, so it gets the same
// tint as an image over its own background.
const TURNING_ROW =
  "bg-primary/5 hover:bg-primary/10 dark:bg-primary/15 dark:hover:bg-primary/20";
const TURNING_CELL =
  "[background-image:linear-gradient(hsl(var(--primary)/0.05),hsl(var(--primary)/0.05))] dark:[background-image:linear-gradient(hsl(var(--primary)/0.15),hsl(var(--primary)/0.15))]";

/** One row per concurrency with every figure of the level. */
export function LevelTable({
  levels,
  turningPoint,
}: {
  levels: Level[];
  turningPoint: number | null;
}) {
  const { t } = useTranslation();
  const format = useBenchmarkFormat();

  return (
    <Section title={t("benchmarks.sections.levels")}>
      <div className="rounded-md border border-border">
        <Table>
          {/* Heads may wrap between words, so the figures set the widths. */}
          <TableHeader className="bg-muted [&_th]:h-auto [&_th]:py-2 [&_th]:[word-break:keep-all]">
            <TableRow>
              <TableHead rowSpan={2} className={cn(STICKY, "bg-muted")}>
                {t("benchmarks.fields.concurrency")}
              </TableHead>
              <TableHead rowSpan={2} className={NUMBER}>
                {t("benchmarks.fields.speed")}
              </TableHead>
              <TableHead rowSpan={2} className={NUMBER}>
                {t("benchmarks.fields.requestsPerSecond")}
              </TableHead>
              <TableHead colSpan={4} className={cn(GROUP_START, "text-center")}>
                {t("benchmarks.fields.ttftMs")}
              </TableHead>
              <TableHead colSpan={4} className={cn(GROUP_START, "text-center")}>
                {t("benchmarks.fields.tpotMs")}
              </TableHead>
              <TableHead colSpan={2} className={cn(GROUP_START, "text-center")}>
                {t("benchmarks.fields.tokensMean")}
              </TableHead>
              <TableHead rowSpan={2} className={cn(GROUP_START, NUMBER)}>
                <span className="inline-flex items-center gap-1">
                  {t("benchmarks.fields.cacheHit")}
                  <InfoHint label={t("benchmarks.hints.cacheHit")} />
                </span>
              </TableHead>
              <TableHead rowSpan={2} className={cn(STICKY_END, "bg-muted")}>
                {t("benchmarks.fields.success")}
              </TableHead>
            </TableRow>
            <TableRow>
              {[0, 1].flatMap((group) =>
                STATS.map(([key, label], index) => (
                  <TableHead
                    key={`${group}-${key}`}
                    className={cn(NUMBER, index === 0 && GROUP_START)}
                  >
                    {t(label)}
                  </TableHead>
                )),
              )}
              <TableHead className={cn(NUMBER, GROUP_START)}>
                {t("benchmarks.fields.input")}
              </TableHead>
              <TableHead className={NUMBER}>
                {t("benchmarks.fields.output")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {levels.map((level) => {
              const turning = isTurningLevel(level, turningPoint);
              return (
                <TableRow
                  key={level.concurrency}
                  className={cn(
                    "whitespace-nowrap tabular-nums",
                    turning && TURNING_ROW,
                  )}
                >
                  <TableCell
                    className={cn(
                      STICKY,
                      "font-medium",
                      turning && TURNING_CELL,
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Figure
                        value={level.concurrency}
                        format={format.number}
                      />
                      {turning && (
                        <Badge>{t("benchmarks.summary.turningPoint")}</Badge>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className={cn(NUMBER, KEY_FIGURE)}>
                    <Figure
                      value={level.output_tokens_per_second}
                      format={format.speed}
                    />
                  </TableCell>
                  <TableCell className={NUMBER}>
                    <Figure
                      value={level.requests_per_second}
                      format={(value) => format.number(value, 2)}
                    />
                  </TableCell>
                  {[level.ttft_ms, level.tpot_ms].flatMap((stats, group) =>
                    STATS.map(([key], index) => (
                      <TableCell
                        key={`${group}-${key}`}
                        className={cn(
                          NUMBER,
                          index === 0 && GROUP_START,
                          group === 0 && key === "p50" && KEY_FIGURE,
                        )}
                      >
                        <Figure value={stats?.[key]} format={format.ms} />
                      </TableCell>
                    )),
                  )}
                  <TableCell className={cn(NUMBER, GROUP_START)}>
                    <Figure
                      value={level.input_tokens_mean}
                      format={format.number}
                    />
                  </TableCell>
                  <TableCell className={NUMBER}>
                    <Figure
                      value={level.output_tokens_mean}
                      format={format.number}
                    />
                  </TableCell>
                  <TableCell className={cn(NUMBER, GROUP_START)}>
                    <Figure value={cacheHit(level)} format={format.share} />
                  </TableCell>
                  <TableCell
                    className={cn(STICKY_END, turning && TURNING_CELL)}
                  >
                    <Success level={level} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </Section>
  );
}

/** The success rate, what went wrong, and the most frequent error. */
const Success = ({ level }: { level: Level }) => {
  const { t } = useTranslation();
  const format = useBenchmarkFormat();
  const outcome = levelOutcome(level);

  return (
    <div className="flex items-center gap-x-3">
      <span
        className={cn("tabular-nums", hasTooManyFailures(level) && TONE.notice)}
      >
        <Figure value={successRatio(level)} format={format.share} />
      </span>
      {outcome && (
        <span className={cn("text-xs", TONE[outcome.tone])}>
          {t(outcome.key, {
            finished: format.number(finishedRequests(level)),
            requests: format.number(level.requests),
          })}
        </span>
      )}
      {level.error && (
        <ErrorPopover error={level.error} failed={level.failed} />
      )}
    </div>
  );
};

const ErrorPopover = ({
  error,
  failed,
}: {
  error: LevelError;
  failed: number;
}) => {
  const { t } = useTranslation();
  const format = useBenchmarkFormat();
  return (
    <Popover>
      <PopoverTrigger className="rounded text-xs text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {t("benchmarks.table.showError")}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-96 max-w-[90vw] whitespace-normal text-sm"
      >
        <p className="font-medium leading-6">
          {t("benchmarks.table.failedRequests", {
            count: failed,
            value: format.number(failed),
          })}
        </p>
        <p className="text-muted-foreground">
          {t("benchmarks.table.topError", {
            count: error.count,
            value: format.number(error.count),
          })}
        </p>
        <ErrorDetail text={errorText(error)} />
      </PopoverContent>
    </Popover>
  );
};
