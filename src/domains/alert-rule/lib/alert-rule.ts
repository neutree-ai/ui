import type { TFunction } from "i18next";
import type { AlertRuleAlert } from "@/domains/alert-rule/types";
import { field } from "@/foundation/scene/detail-field";

export const ALERT_RULES_PATH = "/alert-rules";

/** How often a rule runs, in the largest whole unit. */
export const ruleIntervalText = (seconds: number, t: TFunction): string =>
  seconds > 0 && seconds % 60 === 0
    ? t("alert_rules.interval.minutes", { count: seconds / 60 })
    : t("alert_rules.interval.seconds", { count: seconds });

/**
 * One alert per value of these labels, or a single global alert. Endpoint
 * names are unique within a workspace, so `endpoint` implies `workspace`.
 */
export const alertScopeText = (alert: AlertRuleAlert, t: TFunction): string => {
  const labels = alert.labels.includes("endpoint")
    ? alert.labels.filter((label) => label !== "workspace")
    : alert.labels;

  switch (labels.length) {
    case 0:
      return t("alert_rules.scope.global");
    case 1:
      return t("alert_rules.scope.perOne", { label: labels[0] });
    case 2:
      return t("alert_rules.scope.perTwo", {
        first: labels[0],
        second: labels[1],
      });
    default:
      return t("alert_rules.scope.perMany", {
        head: labels.slice(0, -1).join(", "),
        last: labels[labels.length - 1],
      });
  }
};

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
