import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useTranslation } from "@/foundation/lib/i18n";
import { Disclosure } from "@/foundation/scene/Disclosure";
import { useBenchmarkFormat } from "../hooks/use-benchmark-format";
import { cacheHit, hasP99, isMeasured } from "../lib/levels";
import type { LatencyStats, Level } from "../types";
import { Figure } from "./Figure";
import { HintedHead } from "./HintedHead";

/** The figures an expert asks for, closed at first. */
export function MoreMetrics({ levels }: { levels: Level[] }) {
  const { t } = useTranslation();
  const format = useBenchmarkFormat();
  const measured = levels.filter(isMeasured);

  return (
    <Disclosure
      title={t("benchmarks.sections.more")}
      summary={t("benchmarks.more.summary")}
      contentClassName="space-y-6 bg-card"
      className="bg-card"
    >
      <LatencyTable
        title={t("benchmarks.more.wait")}
        levels={measured}
        stats={(level) => level.ttft_ms}
      />
      <LatencyTable
        title={t("benchmarks.more.interval")}
        levels={measured}
        stats={(level) => level.tpot_ms}
      />
      <MetricTable title={t("benchmarks.more.other")}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("benchmarks.fields.concurrency")}</TableHead>
            <TableHead>{t("benchmarks.more.requestsPerSecond")}</TableHead>
            <TableHead>{t("benchmarks.more.inputMean")}</TableHead>
            <TableHead>{t("benchmarks.more.outputMean")}</TableHead>
            <HintedHead
              label={t("benchmarks.more.cacheHit")}
              hint={t("benchmarks.hints.cacheHit")}
            />
          </TableRow>
        </TableHeader>
        <TableBody>
          {measured.map((level) => (
            <TableRow key={level.concurrency} className="tabular-nums">
              <TableCell className="font-medium">
                <Figure value={level.concurrency} format={format.number} />
              </TableCell>
              <TableCell>
                <Figure
                  value={level.requests_per_second}
                  format={(value) => format.number(value, 2)}
                />
              </TableCell>
              <TableCell>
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
                {cacheHit(level) === null ? (
                  <Remark text={t("benchmarks.more.notReported")} />
                ) : (
                  <Figure value={cacheHit(level)} format={format.share} />
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </MetricTable>
    </Disclosure>
  );
}

const LatencyTable = ({
  title,
  levels,
  stats,
}: {
  title: string;
  levels: Level[];
  stats: (level: Level) => LatencyStats | null | undefined;
}) => {
  const { t } = useTranslation();
  const { number, duration } = useBenchmarkFormat();
  return (
    <MetricTable title={title}>
      <TableHeader>
        <TableRow>
          <TableHead>{t("benchmarks.fields.concurrency")}</TableHead>
          <TableHead>{t("benchmarks.more.mean")}</TableHead>
          <TableHead>{t("benchmarks.more.p50")}</TableHead>
          <TableHead>{t("benchmarks.more.p90")}</TableHead>
          <HintedHead
            label={t("benchmarks.more.p99")}
            hint={t("benchmarks.hints.p99")}
          />
        </TableRow>
      </TableHeader>
      <TableBody>
        {levels.map((level) => (
          <TableRow key={level.concurrency} className="tabular-nums">
            <TableCell className="font-medium">
              <Figure value={level.concurrency} format={number} />
            </TableCell>
            <TableCell>
              <Figure value={stats(level)?.mean} format={duration} />
            </TableCell>
            <TableCell>
              <Figure value={stats(level)?.p50} format={duration} />
            </TableCell>
            <TableCell>
              <Figure value={stats(level)?.p90} format={duration} />
            </TableCell>
            <TableCell>
              {hasP99(level) ? (
                <Figure value={stats(level)?.p99} format={duration} />
              ) : (
                <Remark text={t("benchmarks.more.fewSamples")} />
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </MetricTable>
  );
};

const MetricTable = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <div>
    <h3 className="mb-2 text-sm font-medium leading-5">{title}</h3>
    <div className="rounded-md border border-border">
      <Table className="min-w-[640px] table-fixed">{children}</Table>
    </div>
  </div>
);

const Remark = ({ text }: { text: string }) => (
  <span className="text-muted-foreground">{text}</span>
);
