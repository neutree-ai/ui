import type { TFunction } from "i18next";
import type { AlertRule, AlertRuleAlert } from "@/domains/alert-rule/types";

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

/** A table row: one emitted alert, the first of its rule carrying the rule cells. */
type AlertRuleRow = {
  key: string;
  rule: AlertRule;
  alert: AlertRuleAlert;
  /** Rows the rule cells span; 0 on the rule's later rows. */
  ruleRowSpan: number;
};

export const alertRuleRows = (rules: AlertRule[]): AlertRuleRow[] =>
  rules.flatMap((rule) =>
    rule.alerts.map((alert, i) => ({
      key: `${rule.name}/${alert.alertname}`,
      rule,
      alert,
      ruleRowSpan: i === 0 ? rule.alerts.length : 0,
    })),
  );
