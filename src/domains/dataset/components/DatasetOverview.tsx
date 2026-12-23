import type { ReactNode } from "react";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { Section } from "@/foundation/scene/Section";
import { FieldValue } from "@/foundation/type/FieldValue";
import { isBuiltinDataset, isUniformLength } from "../lib/dataset";
import { accessLogSourceFields, lengthFields } from "../lib/detail-fields";
import { datasetIntro } from "../lib/intro";
import type { Dataset } from "../types";
import { LengthHistogramChart } from "./LengthHistogramChart";
import { SharedPrefix } from "./SharedPrefix";
import { TokenCount } from "./TokenCount";

/** What a ready dataset contains, read from `status.summary` alone. */
export function DatasetOverview({ dataset }: { dataset: Dataset }) {
  const { t } = useTranslation();
  const summary = dataset.status?.summary;
  const intro = datasetIntro(dataset, t);
  const lengths = [
    {
      title: t("datasets.lengths.input"),
      median: t("datasets.fields.inputP50"),
      stats: summary?.input_tokens,
      histogram: summary?.input_histogram,
    },
    {
      title: t("datasets.lengths.output"),
      median: t("datasets.fields.outputP50"),
      stats: summary?.output_tokens,
      histogram: summary?.output_histogram,
    },
  ].map((length) => ({ ...length, uniform: isUniformLength(length.stats) }));
  const charts = lengths.filter(({ uniform }) => !uniform);

  return (
    <div className="space-y-3">
      <Section title={t("datasets.sections.summary")}>
        {intro && <p className="mb-5 text-sm leading-6">{intro}</p>}
        <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
          <Figure label={t("datasets.fields.requests")}>
            <FieldValue value={summary?.requests} />
          </Figure>
          {lengths.map(({ title, median, stats, uniform }) => (
            // One length for every request is that length, not a median.
            <Figure key={title} label={uniform ? title : median}>
              <TokenCount value={stats?.p50} />
            </Figure>
          ))}
          <Figure label={t("datasets.fields.sharedPrefix")}>
            <SharedPrefix summary={summary} />
          </Figure>
        </div>
      </Section>

      {!isBuiltinDataset(dataset) && (
        <Section title={t("datasets.sections.source")}>
          <DetailFields
            fields={accessLogSourceFields(dataset)}
            record={dataset}
          />
        </Section>
      )}

      {charts.length > 0 && (
        <div
          className={cn("grid gap-3", charts.length > 1 && "xl:grid-cols-2")}
        >
          {charts.map(({ title, stats, histogram }) => (
            <Section key={title} title={title}>
              <LengthHistogramChart histogram={histogram} label={title} />
              <DetailFields
                fields={lengthFields}
                record={stats}
                className="mt-5 grid-cols-2"
              />
            </Section>
          ))}
        </div>
      )}
    </div>
  );
}

const Figure = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <div className="min-w-0">
    <div className="text-xs font-medium leading-5 text-muted-foreground">
      {label}
    </div>
    <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
      {children}
    </div>
  </div>
);
