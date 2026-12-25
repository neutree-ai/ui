import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { formatCatalogFeature } from "@/domains/endpoint/lib/catalog-origin";
import {
  endpointConfigurationSummary,
  type SummaryRow,
} from "@/domains/endpoint/lib/endpoint-display-summary";
import {
  placementScope,
  placementSummary,
} from "@/domains/endpoint/lib/placement";
import {
  CAPACITY_METRIC_LABELS,
  type EndpointReviewContext,
  formatCapacityValue,
} from "@/domains/endpoint/lib/review-context";
import { schedulerLabel } from "@/domains/endpoint/lib/scheduler";
import type { Endpoint } from "@/domains/endpoint/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { KeyValueList } from "./KeyValueList";

type Props = {
  values: Endpoint;
  reviewContext: EndpointReviewContext;
  composeError?: string | null;
  modelRequired?: boolean;
};

export function EndpointConfigurationSummary({
  values,
  reviewContext,
  composeError,
  modelRequired = true,
}: Props) {
  const { t } = useTranslation();
  const spec = values.spec;
  const summary = endpointConfigurationSummary(spec, t);
  const scope = placementScope(spec.placement);
  const groups = spec.placement?.device_selector ?? [];
  const placement = [
    placementSummary({ node_selector: spec.placement?.node_selector }),
    groups.length
      ? t("endpoints.placement.poolSummary", {
          nodes: groups.length,
          count: groups.reduce((total, group) => total + group.ids.length, 0),
        })
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const engineArgs = Object.entries(
    (spec.variables?.engine_args as Record<string, unknown> | undefined) ?? {},
  );
  const env = Object.entries(spec.env ?? {});
  const schedulerType = spec.deployment_options?.scheduler?.type;
  const scheduler = schedulerLabel(schedulerType, t) ?? schedulerType;

  return (
    <div className="space-y-5">
      {composeError && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertDescription>{composeError}</AlertDescription>
        </Alert>
      )}

      <ConfigSection title={t("endpoints.wizard.summary.deployment")}>
        <ConfigRow label={t("common.fields.cluster")}>
          <span className="inline-flex flex-wrap items-baseline justify-end gap-x-1.5 gap-y-0.5">
            <span>{summary.cluster || <EmptyValue />}</span>
            <span className="text-xs text-muted-foreground">
              · {t("endpoints.fields.nodeCount")}{" "}
              {reviewContext.nodeCount ?? <EmptyValue />}
            </span>
          </span>
        </ConfigRow>
        <ConfigRow label={t("endpoints.fields.replicas")}>
          {summary.replicas}
        </ConfigRow>
        {placement && (
          <ConfigRow label={t("endpoints.placement.title")}>
            <span className="break-all">{placement}</span>
          </ConfigRow>
        )}
        <ConfigRow label={t("endpoints.fields.schedulerType")}>
          {scheduler || <EmptyValue />}
        </ConfigRow>
      </ConfigSection>

      {modelRequired && (
        <ConfigSection title={t("endpoints.wizard.summary.model")}>
          {reviewContext.catalogOrigin && (
            <>
              <ConfigRow label={t("endpoints.wizard.summary.catalog")}>
                {reviewContext.catalogOrigin.catalog}
              </ConfigRow>
              {reviewContext.catalogOrigin.variant && (
                <>
                  <ConfigRow label={t("endpoints.recipe.variant", "Variant")}>
                    {reviewContext.catalogOrigin.variant}
                  </ConfigRow>
                  <ConfigRow label={t("endpoints.recipe.features", "Features")}>
                    {reviewContext.catalogOrigin.features.length ? (
                      <span className="space-y-1">
                        {reviewContext.catalogOrigin.features.map((feature) => (
                          <span
                            key={`${feature.name}:${feature.value ?? ""}`}
                            className="block break-words"
                          >
                            {formatCatalogFeature(feature)}
                          </span>
                        ))}
                        {reviewContext.catalogOrigin.featuresUnreadable && (
                          <span className="block text-muted-foreground">
                            {t("endpoints.origin.featuresUnreadable")}
                          </span>
                        )}
                      </span>
                    ) : reviewContext.catalogOrigin.featuresUnreadable ? (
                      <span className="text-muted-foreground">
                        {t("endpoints.origin.featuresUnreadable")}
                      </span>
                    ) : (
                      <EmptyValue />
                    )}
                  </ConfigRow>
                </>
              )}
            </>
          )}
          <ConfigRows rows={summary.model} />
        </ConfigSection>
      )}

      <ConfigSection title={t("endpoints.wizard.summary.runtime")}>
        <ConfigRows rows={summary.runtime} />
      </ConfigSection>

      <ConfigSection title={t("endpoints.wizard.summary.resources")}>
        <ConfigRows rows={summary.resources} />
      </ConfigSection>

      {(reviewContext.clusterCapacity ||
        reviewContext.clusterCapacityUnavailable) && (
        <ConfigSection
          title={
            placement
              ? t("endpoints.placement.precheck")
              : t(
                  "endpoints.wizard.summary.clusterCapacity",
                  "Available cluster capacity",
                )
          }
        >
          {reviewContext.clusterCapacityUnavailable ? (
            <ConfigRow
              label={t("endpoints.wizard.summary.capacity", "Cluster capacity")}
            >
              {t("endpoints.messages.clusterResourcesUnavailable")}
            </ConfigRow>
          ) : (
            reviewContext.clusterCapacity?.map((metric) => {
              const { label, unit } = CAPACITY_METRIC_LABELS[metric.key];
              return (
                <ConfigRow key={metric.key} label={t(label)}>
                  {placement ? (
                    <>
                      {capacityValue(metric.requested)} /{" "}
                      {capacityValue(metric.available)}
                    </>
                  ) : (
                    <>
                      {capacityValue(metric.available)}{" "}
                      {t("endpoints.wizard.summary.available", "available")} /{" "}
                      {capacityValue(metric.total)}
                    </>
                  )}
                  {unit ? ` ${t(unit)}` : ""}
                </ConfigRow>
              );
            })
          )}
          {scope === "devices" && (
            <p className="text-xs text-muted-foreground">
              {t("endpoints.placement.limitHint")}
            </p>
          )}
        </ConfigSection>
      )}

      <ConfigSection title={t("endpoints.wizard.summary.variables")}>
        <div className="space-y-1">
          <div className="text-xs font-medium text-muted-foreground">
            {t("endpoints.fields.engineVariables")}
          </div>
          {engineArgs.length > 0 ? (
            <KeyValueList entries={engineArgs} />
          ) : (
            <EmptyValue />
          )}
        </div>
        <div className="space-y-1 pt-2">
          <div className="text-xs font-medium text-muted-foreground">
            {t("endpoints.fields.environment")}
          </div>
          {env.length > 0 ? <KeyValueList entries={env} /> : <EmptyValue />}
        </div>
      </ConfigSection>
    </div>
  );
}

const ConfigSection = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <section className="space-y-1.5">
    <h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>
    <dl className="divide-y">{children}</dl>
  </section>
);

const ConfigRow = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 py-1.5 text-xs">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 break-words text-foreground">{children}</dd>
  </div>
);

const ConfigRows = ({ rows }: { rows: SummaryRow[] }) => (
  <>
    {rows.map((row) => (
      <ConfigRow key={row.label} label={row.label}>
        {row.value || <EmptyValue />}
      </ConfigRow>
    ))}
  </>
);

const capacityValue = (value: number | null) =>
  value == null ? <EmptyValue /> : formatCapacityValue(value);
