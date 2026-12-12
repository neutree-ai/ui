import { Badge } from "@/components/ui/badge";
import type { EndpointKind } from "@/domains/billing/lib/billing-display";
import { useTranslation } from "@/foundation/lib/i18n";
import { EndpointKindBadge } from "./EndpointKindBadge";

/** An endpoint's name with its type badge, and a Deleted badge when gone. */
export const EndpointName = ({
  endpoint,
  endpointKind,
  deleted,
}: {
  endpoint: string;
  endpointKind: EndpointKind;
  deleted: boolean;
}) => {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="font-medium">{endpoint}</span>
      <EndpointKindBadge kind={endpointKind} />
      {deleted && (
        <Badge variant="outline" className="text-muted-foreground">
          {t("billing_prices.deleted")}
        </Badge>
      )}
    </span>
  );
};
