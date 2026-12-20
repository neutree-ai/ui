import { AlertDescription, Alert as Callout } from "@/components/ui/alert";
import { alertText, isStaleAlert } from "@/domains/alert/lib/alert-display";
import { alertDetailFields } from "@/domains/alert/lib/detail-fields";
import { alertStatePhases } from "@/domains/alert/lib/phases";
import type { Alert } from "@/domains/alert/types";
import { alertNameText } from "@/foundation/alert/alert-labels";
import { useTranslation } from "@/foundation/lib/i18n";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { DetailDrawer } from "@/foundation/scene/DetailDrawer";
import { DetailFields } from "@/foundation/scene/DetailFields";

type Props = {
  alert: Alert | null;
  onClose: () => void;
};

/** Everything the API keeps about one alert: labels, annotations, times, source. */
export const AlertDetailDrawer = ({ alert, onClose }: Props) => {
  const { t } = useTranslation();
  const description = alert && alertText(alert, "description", t);
  return (
    <DetailDrawer
      open={alert !== null}
      onClose={onClose}
      testId="alert-detail-drawer"
      title={
        alert && (
          <>
            {alertNameText(alert.alertname, t)}
            <PhaseStatus
              status={{ phase: alert.state }}
              phases={alertStatePhases}
            />
          </>
        )
      }
      description={
        alert &&
        (alertText(alert, "summary", t) || t("alerts.detail.noSummary"))
      }
    >
      {alert && (
        <>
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
        </>
      )}
    </DetailDrawer>
  );
};
