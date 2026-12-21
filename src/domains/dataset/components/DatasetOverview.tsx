import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useTranslation } from "@/foundation/lib/i18n";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { InfoHint } from "@/foundation/scene/InfoHint";
import { Section } from "@/foundation/scene/Section";
import { FieldValue } from "@/foundation/type/FieldValue";
import { isBuiltinDataset, prefixNotice, uniformLength } from "../lib/dataset";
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
  const { t, i18n } = useTranslation();
  const summary = dataset.status?.summary;
  const truncated = truncatedNotice(dataset, t);
  const notice = prefixNotice(summary, t, i18n.resolvedLanguage);

  return (
    <div className="space-y-3">
      <Section title={t("datasets.sections.about")}>
        <p className="text-sm leading-6">{datasetIntro(dataset, t)}</p>
        <div className="mt-5 grid grid-cols-2 gap-5 lg:grid-cols-4">
          <Figure
            label={t("datasets.fields.requests")}
            hint={t("datasets.hints.requests")}
          >
            <FieldValue value={summary?.requests} />
          </Figure>
          <Figure
            label={t("datasets.fields.inputMedian")}
            hint={t("datasets.hints.input")}
          >
            <TokenCount value={summary?.input_tokens?.p50} />
          </Figure>
          <Figure
            label={t("datasets.fields.outputMedian")}
            hint={t("datasets.hints.output")}
          >
            <TokenCount value={summary?.output_tokens?.p50} />
          </Figure>
          <Figure
            label={t("datasets.fields.sharedPrefix")}
            hint={t("datasets.hints.sharedPrefix")}
          >
            <SharedPrefix summary={summary} />
          </Figure>
        </div>
        {notice && (
          <Alert variant="warning" className="mt-5">
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        )}
      </Section>

      {!isBuiltinDataset(dataset) && (
        <Section title={t("datasets.sections.source")}>
          {truncated && (
            <Alert variant="info" className="mb-5">
              <AlertDescription>{truncated}</AlertDescription>
            </Alert>
          )}
          <DetailFields fields={accessLogSourceFields} record={dataset} />
        </Section>
      )}

      <div className="grid gap-3 xl:grid-cols-2">
        <LengthSection
          title={t("datasets.lengths.input")}
          hint={t("datasets.hints.inputChart")}
          stats={summary?.input_tokens}
          histogram={summary?.input_histogram}
        />
        <LengthSection
          title={t("datasets.lengths.output")}
          hint={t("datasets.hints.outputChart")}
          stats={summary?.output_tokens}
          histogram={summary?.output_histogram}
        />
      </div>
    </div>
  );
}

const Figure = ({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: ReactNode;
}) => (
  <div className="min-w-0">
    <div className="flex items-center gap-1 text-xs font-medium leading-5 text-muted-foreground">
      {label}
      <InfoHint label={hint} />
    </div>
    <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
      {children}
    </div>
  </div>
);

const LengthSection = ({
  title,
  hint,
  stats,
  histogram,
}: {
  title: string;
  hint: string;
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
    <Section title={title} hint={hint}>
      <LengthHistogramChart histogram={histogram} label={title} />
      <DetailFields
        fields={lengthFields}
        record={stats}
        className="mt-5 grid-cols-2"
      />
    </Section>
  );
};
