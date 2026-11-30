import { TARGET_STATUS_TONE } from "@/domains/billing/lib/billing-display";
import type { BillingTargetStatus } from "@/domains/billing/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { STATUS_TONE } from "@/foundation/role/status-tone";

export const TargetStatusBadge = ({
  status,
}: {
  status: BillingTargetStatus;
}) => {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium",
        STATUS_TONE[TARGET_STATUS_TONE[status]],
      )}
    >
      {t(`billing_prices.status.${status}`)}
    </span>
  );
};
