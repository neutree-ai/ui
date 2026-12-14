import type { TFunction } from "i18next";
import type { AlertRuleAlert } from "@/domains/alert-rule/types";
import { field } from "@/foundation/scene/detail-field";

export const ALERT_RULES_PATH = "/alert-rules";

/** How often a rule runs, in the largest whole unit. */
export const ruleIntervalText = (seconds: number, t: TFunction): string =>
  seconds > 0 && seconds % 60 === 0
    ? t("alert_rules.interval.minutes", { count: seconds / 60 })
    : t("alert_rules.interval.seconds", { count: seconds });

/** One alert per value of these labels, or a single global alert. */
export const alertScopeText = (alert: AlertRuleAlert, t: TFunction): string =>
  alert.labels.length === 0
    ? t("alert_rules.scope.global")
    : t("alert_rules.scope.perLabels", { labels: alert.labels.join(", ") });

/** The conditions of one emitted alert, as detail fields. */
export const ruleAlertFields = [
  field(
    "alert_rules.fields.fireCondition",
    (a: AlertRuleAlert) => a.fire_condition,
  ),
  field(
    "alert_rules.fields.resolveCondition",
    (a: AlertRuleAlert) => a.resolve_condition,
  ),
];
