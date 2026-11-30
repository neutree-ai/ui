import { Badge } from "@/components/ui/badge";
import { useTranslation } from "@/foundation/lib/i18n";

export const EndpointKindBadge = ({
  kind,
}: {
  kind: "internal" | "external";
}) => {
  const { t } = useTranslation();
  return kind === "external" ? (
    <Badge variant="outline">{t("billing_prices.endpointType.external")}</Badge>
  ) : (
    <Badge variant="secondary">
      {t("billing_prices.endpointType.internal")}
    </Badge>
  );
};
