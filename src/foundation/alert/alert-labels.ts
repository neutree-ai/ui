import type { TFunction } from "i18next";
import { phases } from "@/foundation/role/phases";

/**
 * How an alert's name and severity read, wherever alerts appear: the Alerts
 * list and drawer, and the alerts each built-in rule emits. The stored values
 * stay raw (they are query and matching keys); one this UI has no text for
 * shows as stored.
 */

/** The alertname as people read it. */
export const alertNameText = (alertname: string, t: TFunction): string =>
  t(`alerts.names.${alertname}`, { defaultValue: alertname });

/** Critical stands out; every other severity reads as neutral. */
export const alertSeverityPhases = phases(
  "alerts.severities",
  { critical: "serious" },
  { fallback: "neutral" },
);

/** A severity as people read it. */
export const alertSeverityText = (severity: string, t: TFunction): string =>
  t(alertSeverityPhases.label(severity), { defaultValue: severity });
