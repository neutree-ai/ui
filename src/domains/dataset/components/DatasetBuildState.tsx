import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { LoadingIcon } from "@/components/ui/loading";
import { useTranslation } from "@/foundation/lib/i18n";
import { CreateButton } from "@/foundation/scene/CreateButton";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { Section } from "@/foundation/scene/Section";
import { buildState, failureOf, isUnfinished } from "../lib/dataset";
import { requestedSourceFields } from "../lib/detail-fields";
import type { Dataset } from "../types";

/** A dataset without contents: being built, failed or cancelled. */
export function DatasetBuildState({ dataset }: { dataset: Dataset }) {
  const { t } = useTranslation();

  return (
    <div className="space-y-3">
      {isUnfinished(dataset) ? (
        <Progress
          state={buildState(dataset)}
          error={dataset.status?.error_message}
        />
      ) : (
        <Ended failure={failureOf(dataset)} />
      )}
      <Section title={t("datasets.sections.source")}>
        <DetailFields fields={requestedSourceFields} record={dataset} />
      </Section>
    </div>
  );
}

const Progress = ({
  state,
  error,
}: {
  state: "building" | "cancelling";
  error: string | null | undefined;
}) => {
  const { t } = useTranslation();
  return (
    <Section>
      <div className="flex items-start gap-3" role="status">
        <LoadingIcon className="mt-1 shrink-0 text-primary" />
        <div className="min-w-0 space-y-1">
          <p className="text-base font-semibold leading-6">
            {state === "cancelling"
              ? t("datasets.cancelling.title")
              : t("datasets.building.title")}
          </p>
          <p className="text-sm leading-6 text-muted-foreground">
            {state === "cancelling"
              ? t("datasets.cancelling.description")
              : t("datasets.building.description")}
          </p>
        </div>
      </div>
      {error && (
        <Alert variant="warning" className="mt-5">
          <AlertTitle>{t("datasets.building.retrying")}</AlertTitle>
          <ErrorDetail text={error} />
        </Alert>
      )}
    </Section>
  );
};

const Ended = ({ failure }: { failure: ReturnType<typeof failureOf> }) => {
  const { t } = useTranslation();
  return (
    <Alert variant={failure ? "destructive" : "default"}>
      <AlertTitle>
        {failure ? t("datasets.failure.title") : t("datasets.cancelled.title")}
      </AlertTitle>
      <AlertDescription>
        {failure ? t(failure.textKey) : t("datasets.cancelled.description")}
      </AlertDescription>
      {failure?.detail && <ErrorDetail text={failure.detail} />}
      <div className="mt-3">
        <CreateButton variant="outline" size="sm">
          {t("datasets.create")}
        </CreateButton>
      </div>
    </Alert>
  );
};

const ErrorDetail = ({ text }: { text: string }) => (
  <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-5 text-foreground">
    {text}
  </pre>
);
