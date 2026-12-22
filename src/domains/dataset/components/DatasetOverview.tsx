import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useTranslation } from "@/foundation/lib/i18n";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { Section } from "@/foundation/scene/Section";
import { FieldValue } from "@/foundation/type/FieldValue";
import { isBuiltinDataset, uniformLength } from "../lib/dataset";
import {
  accessLogSourceFields,
  lengthFields,
  truncatedNotice,
} from "../lib/detail-fields";
import { datasetIntro } from "../lib/intro";
import type { Dataset, LengthHistogram, LengthStats } from "../types";
import { LengthHistogramChart } from "./LengthHistogramChart";
import { SharedPrefix } from "./SharedPrefix";
import { TokenCount } from "./TokenCount";

/** What a ready dataset contains, read from `status.summary` alone. */
export function DatasetOverview({ dataset }: { dataset: Dataset }) {
  const { t } = useTranslation();
  const summary = dataset.status?.summary;
  const truncated = truncatedNotice(dataset, t);
  const intro = datasetIntro(dataset, t);

  return (
    <div className="space-y-3">
      <Section title={t("datasets.sections.summary")}>
        {intro && <p className="mb-5 text-sm leading-6">{intro}</p>}
        <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
          <Figure label={t("datasets.fields.requests")}>
            <FieldValue value={summary?.requests} />
          </Figure>
          <Figure label={t("datasets.fields.inputP50")}>
            <TokenCount value={summary?.input_tokens?.p50} />
          </Figure>
          <Figure label={t("datasets.fields.outputP50")}>
            <TokenCount value={summary?.output_tokens?.p50} />
          </Figure>
          <Figure label={t("datasets.fields.sharedPrefix")}>
            <SharedPrefix summary={summary} />
          </Figure>
        </div>
      </Section>

      {!isBuiltinDataset(dataset) && (
        <Section title={t("datasets.sections.source")}>
          {truncated && (
            <Alert variant="info" className="mb-5">
              <AlertDescription>{truncated}</AlertDescription>
            </Alert>
          )}
          <DetailFields
            fields={accessLogSourceFields(dataset)}
            record={dataset}
          />
        </Section>
      )}

      <div className="grid gap-3 xl:grid-cols-2">
        <LengthSection
          title={t("datasets.lengths.input")}
          stats={summary?.input_tokens}
          histogram={summary?.input_histogram}
        />
        <LengthSection
          title={t("datasets.lengths.output")}
          stats={summary?.output_tokens}
          histogram={summary?.output_histogram}
        />
      </div>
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

const LengthSection = ({
  title,
  stats,
  histogram,
}: {
  title: string;
  stats: LengthStats | undefined;
  histogram: LengthHistogram | undefined;
}) => {
  const { t, i18n } = useTranslation();
  const uniform = uniformLength(stats);

  // One bar says less than a sentence when every request has the same length.
  if (uniform !== null)
    return (
      <Section title={title}>
        <p className="text-sm leading-6">
          {t("datasets.lengths.uniform", {
            value: uniform.toLocaleString(i18n.resolvedLanguage),
          })}
        </p>
      </Section>
    );

  return (
    <Section title={title}>
      <LengthHistogramChart histogram={histogram} label={title} />
      <DetailFields
        fields={lengthFields}
        record={stats}
        className="mt-5 grid-cols-2"
      />
    </Section>
  );
};
