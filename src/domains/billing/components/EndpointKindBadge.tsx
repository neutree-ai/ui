import { Badge } from "@/components/ui/badge";
import type { EndpointKind } from "@/domains/billing/lib/billing-display";
import { useTranslation } from "@/foundation/lib/i18n";

export const EndpointKindBadge = ({ kind }: { kind: EndpointKind }) => {
  const { t } = useTranslation();
  return kind === "external" ? (
    <Badge variant="outline">{t("billing_prices.endpointType.external")}</Badge>
  ) : (
    <Badge variant="secondary">
      {t("billing_prices.endpointType.internal")}
    </Badge>
  );
};
