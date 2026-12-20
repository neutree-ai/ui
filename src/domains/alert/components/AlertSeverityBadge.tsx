import { Badge } from "@/components/ui/badge";
import { alertSeverityText } from "@/domains/alert/lib/alert-display";
import { useTranslation } from "@/foundation/lib/i18n";
import { FieldValue } from "@/foundation/type/FieldValue";

/** The severity of an alert or alert rule; critical stands out. */
export const AlertSeverityBadge = ({ severity }: { severity: string }) => {
  const { t } = useTranslation();
  return severity ? (
    <Badge
      variant={severity === "critical" ? "destructive" : "secondary"}
      data-testid="alert-severity"
      data-severity={severity}
    >
      {alertSeverityText(severity, t)}
    </Badge>
  ) : (
    <FieldValue value={severity} />
  );
};
