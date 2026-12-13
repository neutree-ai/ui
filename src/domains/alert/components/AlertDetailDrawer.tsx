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
  alertStatePhases,
  alertSummary,
  isStaleAlert,
} from "@/domains/alert/lib/alert-display";
import { alertDetailFields } from "@/domains/alert/lib/detail-fields";
import type { Alert } from "@/domains/alert/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { FieldValue } from "@/foundation/type/FieldValue";

type Props = {
  alert: Alert | null;
  onClose: () => void;
};

/** Everything the API keeps about one alert: labels, annotations, times, source. */
export const AlertDetailDrawer = ({ alert, onClose }: Props) => {
  const { t } = useTranslation();
  const summary = alert && alertSummary(alert);
  return (
    <Sheet open={alert !== null} onOpenChange={(open) => open || onClose()}>
      <SheetContent
        side="right"
        className="flex w-[640px] flex-col sm:max-w-[640px]"
      >
        {alert && (
          <>
            <SheetHeader>
              <SheetTitle className="flex flex-wrap items-center gap-3">
                <FieldValue value={alert.alertname} />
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
                {isStaleAlert(alert) && (
                  <Callout variant="warning">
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
