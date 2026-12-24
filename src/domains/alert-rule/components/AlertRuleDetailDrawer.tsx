import {
  alertScopeText,
  ruleAlertFields,
  ruleDescription,
  ruleDetailFields,
  ruleTitle,
} from "@/domains/alert-rule/lib/alert-rule";
import type { AlertRule } from "@/domains/alert-rule/types";
import { AlertSeverityBadge } from "@/foundation/alert/AlertSeverityBadge";
import { alertNameText } from "@/foundation/alert/alert-labels";
import { useTranslation } from "@/foundation/lib/i18n";
import { DetailDrawer } from "@/foundation/scene/DetailDrawer";
import { DetailFields } from "@/foundation/scene/DetailFields";

type Props = {
  rule: AlertRule | null;
  onClose: () => void;
};

/** One rule in full: what it does, how often it runs, and each alert it emits. */
export const AlertRuleDetailDrawer = ({ rule, onClose }: Props) => {
  const { t } = useTranslation();
  return (
    <DetailDrawer
      open={rule !== null}
      onClose={onClose}
      testId="alert-rule-detail-drawer"
      title={rule && ruleTitle(rule, t)}
      description={rule && ruleDescription(rule, t)}
    >
      {rule && (
        <>
          <DetailFields fields={ruleDetailFields} record={rule} />
          {rule.alerts.map((alert) => (
            <section
              key={alert.alertname}
              className="flex flex-col gap-3 border-t pt-5"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="text-sm font-semibold">
                  {alertNameText(alert.alertname, t)}
                </h3>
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
            </section>
          ))}
        </>
      )}
    </DetailDrawer>
  );
};
