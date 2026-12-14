import { Badge } from "@/components/ui/badge";
import { FieldValue } from "@/foundation/type/FieldValue";

/** The severity of an alert or alert rule; critical stands out. */
export const AlertSeverityBadge = ({ severity }: { severity: string }) =>
  severity ? (
    <Badge variant={severity === "critical" ? "destructive" : "secondary"}>
      {severity}
    </Badge>
  ) : (
    <FieldValue value={severity} />
  );
