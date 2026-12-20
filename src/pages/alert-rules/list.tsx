import { Skeleton } from "@/components/ui/skeleton";
import { AlertSeverityBadge } from "@/domains/alert/components/AlertSeverityBadge";
import { alertNameText } from "@/domains/alert/lib/alert-display";
import { useAlertRules } from "@/domains/alert-rule/hooks/use-alert-rules";
import {
  alertScopeText,
  ruleAlertFields,
  ruleDescription,
  ruleIntervalText,
  ruleTitle,
} from "@/domains/alert-rule/lib/alert-rule";
import { useTranslation } from "@/foundation/lib/i18n";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ListPage } from "@/foundation/scene/ListPage";
import { Section } from "@/foundation/scene/Section";
import { ShowPage } from "@/foundation/scene/ShowPage";

export const AlertRulesList = () => {
  const { t } = useTranslation();
  const { rules, isLoading, isError } = useAlertRules();

  return (
    <ListPage canCreate={false} hint={t("alert_rules.hint")}>
      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : isError ? (
        <EmptyState>{t("alert_rules.loadFailed")}</EmptyState>
      ) : rules.length === 0 ? (
        <EmptyState>{t("alert_rules.empty")}</EmptyState>
      ) : (
        <div className="flex flex-col gap-4">
          {rules.map((rule) => (
            <Section
              key={rule.name}
              title={ruleTitle(rule, t)}
              description={ruleDescription(rule, t) || undefined}
              actions={
                <ShowPage.Meta label={t("alert_rules.fields.interval")}>
                  {ruleIntervalText(rule.interval_seconds, t)}
                </ShowPage.Meta>
              }
              contentClassName="divide-y"
            >
              {rule.alerts.map((alert) => (
                <div
                  key={alert.alertname}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-sm font-semibold">
                      {alertNameText(alert.alertname, t)}
                    </span>
                    <AlertSeverityBadge severity={alert.severity} />
                    <span className="text-sm text-muted-foreground">
                      {alertScopeText(alert, t)}
                    </span>
                  </div>
                  <DetailFields
                    fields={ruleAlertFields}
                    record={{ rule, alert }}
                    className="lg:grid-cols-2"
                  />
                </div>
              ))}
            </Section>
          ))}
        </div>
      )}
    </ListPage>
  );
};
