import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AlertRuleDetailDrawer } from "@/domains/alert-rule/components/AlertRuleDetailDrawer";
import { useAlertRules } from "@/domains/alert-rule/hooks/use-alert-rules";
import {
  ruleDescription,
  ruleIntervalText,
  ruleTitle,
} from "@/domains/alert-rule/lib/alert-rule";
import type { AlertRule } from "@/domains/alert-rule/types";
import { AlertSeverityBadge } from "@/foundation/alert/AlertSeverityBadge";
import { alertNameText } from "@/foundation/alert/alert-labels";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ListPage } from "@/foundation/scene/ListPage";
import { ResourceTabs } from "@/foundation/scene/ResourceTabs";

export const AlertRulesList = () => {
  const { t } = useTranslation();
  const { rules, isLoading, isError } = useAlertRules();
  const [selected, setSelected] = useState<AlertRule | null>(null);

  return (
    <ListPage canCreate={false}>
      <ResourceTabs />
      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : isError ? (
        <EmptyState>{t("alert_rules.loadFailed")}</EmptyState>
      ) : rules.length === 0 ? (
        <EmptyState>{t("alert_rules.empty")}</EmptyState>
      ) : (
        // The rules come from a Go route, not a Refine resource list, so the
        // shared resource table does not apply; this keeps its frame.
        <div className="rounded-md border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("alert_rules.fields.rule")}</TableHead>
                <TableHead>{t("alert_rules.fields.alerts")}</TableHead>
                <TableHead>{t("alert_rules.fields.interval")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.map((rule) => {
                const description = ruleDescription(rule, t);
                return (
                  <TableRow
                    key={rule.name}
                    className="cursor-pointer"
                    onClick={() => setSelected(rule)}
                    data-testid="alert-rule-row"
                    data-row-key={rule.name}
                  >
                    <TableCell>
                      <div className="flex max-w-[520px] flex-col items-start">
                        <Button
                          variant="link"
                          className="h-auto p-0"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelected(rule);
                          }}
                        >
                          {ruleTitle(rule, t)}
                        </Button>
                        {description && (
                          <span className="max-w-full truncate text-xs text-muted-foreground">
                            {description}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <ul className="flex flex-col gap-1.5">
                        {rule.alerts.map((alert) => (
                          <li
                            key={alert.alertname}
                            className="flex items-center gap-2 text-nowrap"
                          >
                            {alertNameText(alert.alertname, t)}
                            <AlertSeverityBadge severity={alert.severity} />
                          </li>
                        ))}
                      </ul>
                    </TableCell>
                    <TableCell className="text-nowrap">
                      {ruleIntervalText(rule.interval_seconds, t)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <AlertRuleDetailDrawer
        rule={selected}
        onClose={() => setSelected(null)}
      />
    </ListPage>
  );
};
