import { Badge } from "@/components/ui/badge";
import {
  alertSeverityPhases,
  alertSeverityText,
} from "@/foundation/alert/alert-labels";
import { useTranslation } from "@/foundation/lib/i18n";
import { phaseTone } from "@/foundation/role/phases";
import { FieldValue } from "@/foundation/type/FieldValue";

/** The severity of an alert or alert rule, toned by `alertSeverityPhases`. */
export const AlertSeverityBadge = ({ severity }: { severity: string }) => {
  const { t } = useTranslation();
  return severity ? (
    <Badge
      variant="outline"
      className={phaseTone(alertSeverityPhases, severity)}
      data-testid="alert-severity"
      data-severity={severity}
    >
      {alertSeverityText(severity, t)}
    </Badge>
  ) : (
    <FieldValue value={severity} />
  );
};
