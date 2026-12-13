import {
  alertDurationMs,
  durationParts,
} from "@/domains/alert/lib/alert-display";
import type { Alert } from "@/domains/alert/types";
import { useTranslation } from "@/foundation/lib/i18n";

/** How long the alert has lasted, counted to the list's last refresh while active. */
export function AlertDuration({
  alert,
}: {
  alert: Pick<Alert, "state" | "starts_at" | "ends_at">;
}) {
  const { t } = useTranslation();
  const { key, values } = durationParts(alertDurationMs(alert, Date.now()));
  return <>{t(key, values)}</>;
}
