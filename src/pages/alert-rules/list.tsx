import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAlertRules } from "@/domains/alert-rule/hooks/use-alert-rules";
import {
  alertRuleRows,
  alertScopeText,
  ruleIntervalText,
} from "@/domains/alert-rule/lib/alert-rule";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ListPage } from "@/foundation/scene/ListPage";
import { FieldValue } from "@/foundation/type/FieldValue";

export const AlertRulesList = () => {
  const { t } = useTranslation();
  const { rules, isLoading, isError } = useAlertRules();
  const rows = alertRuleRows(rules);

  return (
    <ListPage canCreate={false} hint={t("alert_rules.hint")}>
      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : isError ? (
        <EmptyState>{t("alert_rules.loadFailed")}</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>{t("alert_rules.empty")}</EmptyState>
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("alert_rules.fields.rule")}</TableHead>
                <TableHead>{t("alert_rules.fields.interval")}</TableHead>
                <TableHead>{t("alerts.fields.alertname")}</TableHead>
                <TableHead>{t("alerts.fields.severity")}</TableHead>
                <TableHead>{t("alert_rules.fields.scope")}</TableHead>
                <TableHead>{t("alert_rules.fields.fireCondition")}</TableHead>
                <TableHead>
                  {t("alert_rules.fields.resolveCondition")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ key, rule, alert, ruleRowSpan }) => (
                <TableRow key={key}>
                  {ruleRowSpan > 0 && (
                    <>
                      <TableCell rowSpan={ruleRowSpan} className="align-top">
                        <div className="flex max-w-[320px] flex-col gap-1">
                          <span className="font-medium">
                            <FieldValue value={rule.name} />
                          </span>
                          <span className="text-xs text-muted-foreground">
                            <FieldValue value={rule.description} />
                          </span>
                        </div>
                      </TableCell>
                      <TableCell
                        rowSpan={ruleRowSpan}
                        className="whitespace-nowrap align-top"
                      >
                        {ruleIntervalText(rule.interval_seconds, t)}
                      </TableCell>
                    </>
                  )}
                  <TableCell className="align-top">
                    <FieldValue value={alert.alertname} />
                  </TableCell>
                  <TableCell className="align-top">
                    <FieldValue value={alert.severity} />
                  </TableCell>
                  <TableCell className="align-top">
                    {alertScopeText(alert, t)}
                  </TableCell>
                  <TableCell className="align-top">
                    <FieldValue value={alert.fire_condition} />
                  </TableCell>
                  <TableCell className="align-top">
                    <FieldValue value={alert.resolve_condition} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </ListPage>
  );
};
