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
// the table scrolls sideways.
const STICKY = "sticky left-0 z-10 bg-card";
const STICKY_END = "sticky right-0 z-10 bg-card border-l border-border";
const GROUP_START = "border-l border-border";

/** One row per concurrency with every figure of the level. */
export function LevelTable({ levels }: { levels: Level[] }) {
  const { t } = useTranslation();
  const format = useBenchmarkFormat();

  return (
    <Section title={t("benchmarks.sections.levels")}>
      <div className="rounded-md border border-border">
        <Table>
          {/* Heads may wrap so the figures, not the labels, set the widths. */}
          <TableHeader className="bg-muted [&_th]:h-auto [&_th]:py-2">
            <TableRow>
              <TableHead rowSpan={2} className={cn(STICKY, "bg-muted")}>
                {t("benchmarks.fields.concurrency")}
              </TableHead>
              <TableHead rowSpan={2}>{t("benchmarks.fields.speed")}</TableHead>
              <TableHead rowSpan={2}>
                {t("benchmarks.fields.requestsPerSecond")}
              </TableHead>
              <TableHead colSpan={4} className={cn(GROUP_START, "text-center")}>
                {t("benchmarks.fields.ttftMs")}
              </TableHead>
              <TableHead colSpan={4} className={cn(GROUP_START, "text-center")}>
                {t("benchmarks.fields.tpotMs")}
              </TableHead>
              <TableHead rowSpan={2} className={GROUP_START}>
                {t("benchmarks.fields.inputMean")}
              </TableHead>
              <TableHead rowSpan={2}>
                {t("benchmarks.fields.outputMean")}
              </TableHead>
              <TableHead rowSpan={2}>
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
                    className={cn(index === 0 && GROUP_START)}
                  >
                    {t(label)}
                  </TableHead>
                )),
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {levels.map((level) => (
              <TableRow
                key={level.concurrency}
                className="whitespace-nowrap tabular-nums"
              >
                <TableCell className={cn(STICKY, "font-medium")}>
                  <Figure value={level.concurrency} format={format.number} />
                </TableCell>
                <TableCell>
                  <Figure
                    value={level.output_tokens_per_second}
                    format={format.speed}
                  />
                </TableCell>
                <TableCell>
                  <Figure
                    value={level.requests_per_second}
                    format={(value) => format.number(value, 2)}
                  />
                </TableCell>
                {[level.ttft_ms, level.tpot_ms].flatMap((stats, group) =>
                  STATS.map(([key], index) => (
                    <TableCell
                      key={`${group}-${key}`}
                      className={cn(index === 0 && GROUP_START)}
                    >
                      <Figure value={stats?.[key]} format={format.ms} />
                    </TableCell>
                  )),
                )}
                <TableCell className={GROUP_START}>
                  <Figure
                    value={level.input_tokens_mean}
                    format={format.number}
                  />
                </TableCell>
                <TableCell>
                  <Figure
                    value={level.output_tokens_mean}
                    format={format.number}
                  />
                </TableCell>
                <TableCell>
                  <Figure value={cacheHit(level)} format={format.share} />
                </TableCell>
                <TableCell className={STICKY_END}>
                  <Success level={level} />
                </TableCell>
              </TableRow>
            ))}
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
      <span className="tabular-nums">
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
