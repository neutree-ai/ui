import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { AlertSeverityBadge } from "@/domains/alert/components/AlertSeverityBadge";
import { alertNameText } from "@/domains/alert/lib/alert-display";
import {
  alertScopeText,
  ruleAlertFields,
  ruleDescription,
  ruleDetailFields,
  ruleTitle,
} from "@/domains/alert-rule/lib/alert-rule";
import type { AlertRule } from "@/domains/alert-rule/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { DetailFields } from "@/foundation/scene/DetailFields";

type Props = {
  rule: AlertRule | null;
  onClose: () => void;
};

/** One rule in full: what it does, how often it runs, and each alert it emits. */
export const AlertRuleDetailDrawer = ({ rule, onClose }: Props) => {
  const { t } = useTranslation();
  const description = rule && ruleDescription(rule, t);
  return (
    <Sheet open={rule !== null} onOpenChange={(open) => open || onClose()}>
      <SheetContent
        side="right"
        className="flex w-[640px] flex-col sm:max-w-[640px]"
        data-testid="alert-rule-detail-drawer"
        {...(description ? {} : { "aria-describedby": undefined })}
      >
        {rule && (
          <>
            <SheetHeader>
              <SheetTitle>{ruleTitle(rule, t)}</SheetTitle>
              {description && (
                <SheetDescription>{description}</SheetDescription>
              )}
            </SheetHeader>
            <ScrollArea className="-mx-6 flex-1 px-6">
              <div className="space-y-5 pb-6">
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
              </div>
            </ScrollArea>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};
