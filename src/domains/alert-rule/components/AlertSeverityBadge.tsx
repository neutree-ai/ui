import { Badge } from "@/components/ui/badge";

/** The severity an alert rule emits; critical stands out. */
export const AlertSeverityBadge = ({ severity }: { severity: string }) => (
  <Badge variant={severity === "critical" ? "destructive" : "secondary"}>
    {severity}
  </Badge>
);
