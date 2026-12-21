import { useTranslation } from "@/foundation/lib/i18n";
import { InfoHint } from "@/foundation/scene/InfoHint";
import { Section } from "@/foundation/scene/Section";
import { useBenchmarkFormat } from "../hooks/use-benchmark-format";
import type { Conclusion } from "../lib/conclusion";

/** The answer in one or two sentences, first on the page. */
export function BenchmarkConclusion({
  conclusion,
}: {
  conclusion: Conclusion;
}) {
  const { t } = useTranslation();
  const { sentence } = useBenchmarkFormat();

  return (
    <Section>
      <div className="flex items-center gap-1 text-xs font-medium leading-5 text-muted-foreground">
        <h2>{t("benchmarks.sections.conclusion")}</h2>
        <InfoHint label={t("benchmarks.hints.conclusion")} />
      </div>
      <p className="mt-1 max-w-4xl text-lg font-semibold leading-8 text-foreground">
        {conclusion.sentences
          .map(sentence)
          .join(t("benchmarks.conclusion.gap"))}
      </p>
      {conclusion.notes.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm leading-6 text-muted-foreground">
          {conclusion.notes.map((note) => (
            <li key={note.values.concurrency}>{sentence(note)}</li>
          ))}
        </ul>
      )}
    </Section>
  );
}
