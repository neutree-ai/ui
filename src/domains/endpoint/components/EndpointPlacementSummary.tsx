import { Badge } from "@/components/ui/badge";
import { placementDetails } from "@/domains/endpoint/lib/placement";
import type { EndpointPlacement } from "@/domains/endpoint/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { Section } from "@/foundation/scene/Section";

export function EndpointPlacementSummary({
  placement,
  clusterType,
}: {
  placement?: EndpointPlacement | null;
  clusterType?: string;
}) {
  const { t } = useTranslation();
  const details = placementDetails(placement, clusterType);
  if (!details) return null;
  const { labels, groups } = details;
  return (
    <Section
      title={t("endpoints.placement.title")}
      hint={t("endpoints.placement.hint")}
      contentClassName="pt-3"
    >
      <dl className="grid gap-x-8 gap-y-3 text-sm md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          <dt className="mb-2 text-muted-foreground">
            {t("endpoints.placement.labels")}
          </dt>
          <dd className="flex flex-wrap gap-1.5">
            {labels.length === 0 && t("endpoints.placement.unrestricted")}
            {labels.map(([key, value]) => (
              <Badge
                key={key}
                variant="secondary"
                className="whitespace-normal break-all"
              >
                {key}={value || t("clusters.fields.emptyLabelValue")}
              </Badge>
            ))}
          </dd>
        </div>
        <div>
          <dt className="mb-2 text-muted-foreground">
            {t("endpoints.placement.devices")}
          </dt>
          <dd className="space-y-2">
            {groups.length === 0 && t("endpoints.placement.auto")}
            {groups.length > 0 &&
              t("endpoints.placement.poolSummary", {
                nodes: groups.length,
                count: groups.reduce(
                  (total, group) => total + group.ids.length,
                  0,
                ),
              })}
            {groups.map(({ node, ids }) => (
              <div
                key={node}
                className="grid gap-1 break-all lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
              >
                <span className="font-medium">{node}</span>
                <div className="space-y-1">
                  {ids.map((id) => (
                    <code className="block text-xs leading-5" key={id}>
                      {id}
                    </code>
                  ))}
                </div>
              </div>
            ))}
          </dd>
        </div>
      </dl>
    </Section>
  );
}
