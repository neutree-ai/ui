import { AlertDescription, Alert as Callout } from "@/components/ui/alert";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  alertNameText,
  alertStatePhases,
  alertText,
  isStaleAlert,
} from "@/domains/alert/lib/alert-display";
import { alertDetailFields } from "@/domains/alert/lib/detail-fields";
import type { Alert } from "@/domains/alert/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { DetailFields } from "@/foundation/scene/DetailFields";

type Props = {
  alert: Alert | null;
  onClose: () => void;
};

/** Everything the API keeps about one alert: labels, annotations, times, source. */
export const AlertDetailDrawer = ({ alert, onClose }: Props) => {
  const { t } = useTranslation();
  const summary = alert && alertText(alert, "summary", t);
  const description = alert && alertText(alert, "description", t);
  return (
    <Sheet open={alert !== null} onOpenChange={(open) => open || onClose()}>
      <SheetContent
        side="right"
        className="flex w-[640px] flex-col sm:max-w-[640px]"
        data-testid="alert-detail-drawer"
      >
        {alert && (
          <>
            <SheetHeader>
              <SheetTitle className="flex flex-wrap items-center gap-3">
                {alertNameText(alert.alertname, t)}
                <PhaseStatus
                  status={{ phase: alert.state }}
                  phases={alertStatePhases}
                />
              </SheetTitle>
              <SheetDescription>
                {summary || t("alerts.detail.noSummary")}
              </SheetDescription>
            </SheetHeader>
            <ScrollArea className="-mx-6 flex-1 px-6">
              <div className="space-y-5 pb-6">
                {description && (
                  <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">
                    {description}
                  </p>
                )}
                {isStaleAlert(alert) && (
                  <Callout variant="warning" data-testid="alert-stale-notice">
                    <AlertDescription>
                      {t("alerts.detail.staleNotice")}
                    </AlertDescription>
                  </Callout>
                )}
                <DetailFields
                  fields={alertDetailFields(alert)}
                  record={alert}
                  className="lg:grid-cols-2"
                />
              </div>
            </ScrollArea>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};
