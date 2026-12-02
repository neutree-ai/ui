import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useLicense } from "./use-license";

export function SubscriptionExpiryTip() {
  const { t } = useTranslation();
  const { isExpiredSubscription } = useLicense(60_000);

  if (!isExpiredSubscription) return null;

  return (
    <div role="status" className="shrink-0 px-4 pt-2">
      <div className="flex items-start gap-2 rounded-[var(--nt-radius-button)] bg-[var(--nt-fill-serious-light)] px-3 py-[7px] text-[var(--nt-text-colorful-serious)]">
        <span
          aria-hidden="true"
          className="mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--nt-fill-serious-base)] text-[var(--nt-text-neutral-ontint)]"
        >
          <X className="h-2.5 w-2.5" strokeWidth={3} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p className="text-xs leading-[18px]">
            {t("license.subscriptionExpired")}
          </p>
          <Button
            variant="link"
            size="sm"
            className="h-auto shrink-0 p-0 text-xs leading-[18px]"
            asChild
          >
            <Link to="/license">{t("license.update.title")}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
