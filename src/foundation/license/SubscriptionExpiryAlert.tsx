import { CircleX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useLicense } from "./use-license";

export function SubscriptionExpiryAlert() {
  const { t } = useTranslation();
  const { isExpiredSubscription } = useLicense(60_000);

  if (!isExpiredSubscription) return null;

  return (
    <div className="shrink-0 px-4 pt-4">
      <Alert variant="destructive" className="border-0 py-2 [&>svg]:top-2.5">
        <CircleX
          aria-hidden="true"
          className="h-5 w-5 fill-current stroke-[var(--nt-text-neutral-ontint)] [&>circle]:stroke-current"
        />
        <AlertDescription className="flex flex-col gap-1 font-medium leading-6 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <span>{t("license.subscriptionExpired")}</span>
          <Button
            variant="link"
            className="h-auto shrink-0 self-start p-0 leading-6 sm:self-auto"
            asChild
          >
            <Link to="/license">{t("license.update.title")}</Link>
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}
