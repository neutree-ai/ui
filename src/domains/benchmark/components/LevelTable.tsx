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
import { Section } from "@/foundation/scene/Section";
import { useBenchmarkFormat } from "../hooks/use-benchmark-format";
import {
  errorText,
  finishedRequests,
  levelOutcome,
  successRatio,
} from "../lib/levels";
import type { Level, LevelError } from "../types";
import { Figure } from "./Figure";
import { HintedHead } from "./HintedHead";

const TONE = {
  muted: "text-muted-foreground",
  notice: "text-[var(--nt-fill-notice-base)]",
  serious: "text-[var(--nt-fill-serious-base)]",
};

/** One row per concurrency, with the medians only. */
export function LevelTable({ levels }: { levels: Level[] }) {
  const { t } = useTranslation();
  const format = useBenchmarkFormat();

  return (
    <Section
      title={t("benchmarks.sections.levels")}
      description={t("benchmarks.table.description")}
    >
      <div className="rounded-md border border-border">
        <Table className="min-w-[640px]">
          <TableHeader>
            <TableRow>
              <TableHead>{t("benchmarks.fields.concurrency")}</TableHead>
              <HintedHead
                label={t("benchmarks.fields.speed")}
                hint={t("benchmarks.hints.speed")}
              />
              <HintedHead
                label={t("benchmarks.fields.wait")}
                hint={t("benchmarks.hints.wait")}
              />
              <HintedHead
                label={t("benchmarks.fields.interval")}
                hint={t("benchmarks.hints.interval")}
              />
              <HintedHead
                label={t("benchmarks.fields.success")}
                hint={t("benchmarks.hints.success")}
              />
            </TableRow>
          </TableHeader>
          <TableBody>
            {levels.map((level) => (
              <TableRow key={level.concurrency}>
                <TableCell className="font-medium tabular-nums">
                  <Figure value={level.concurrency} format={format.number} />
                </TableCell>
                <TableCell className="tabular-nums">
                  <Figure
                    value={level.output_tokens_per_second}
                    format={format.speed}
                  />
                </TableCell>
                <TableCell className="tabular-nums">
                  <Figure value={level.ttft_ms?.p50} format={format.duration} />
                </TableCell>
                <TableCell className="tabular-nums">
                  <Figure value={level.tpot_ms?.p50} format={format.duration} />
                </TableCell>
                <TableCell>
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
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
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
      <PopoverContent align="end" className="w-96 max-w-[90vw] text-sm">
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
