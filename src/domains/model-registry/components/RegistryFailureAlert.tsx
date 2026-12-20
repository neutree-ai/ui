import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ModelReferenceList } from "@/domains/model-registry/components/ModelReferenceList";
import { RegistryProblemList } from "@/domains/model-registry/components/RegistryProblemList";
import type { RegistryProblem } from "@/foundation/model-reference/registry-models";
import type { ModelReference } from "@/foundation/types/model-types";

/** A refused registry call (upload or inbox import): its summary, what the
 * server listed, and its message. */
export const RegistryFailureAlert = ({
  title,
  tone,
  problems,
  references,
  hint,
  detail,
  testId,
  children,
}: {
  title: string;
  tone: "warning" | "destructive";
  problems: RegistryProblem[];
  references: ModelReference[];
  /** A translated line on what to check, above the server's message. */
  hint?: string;
  /** The server's own message. */
  detail: string;
  testId: string;
  /** Actions shown under the message. */
  children?: ReactNode;
}) => (
  <Alert variant={tone} data-testid={testId}>
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription>
      <div className="space-y-2 text-xs">
        <RegistryProblemList problems={problems} tone="error" />
        <ModelReferenceList references={references} />
        {hint ? <p>{hint}</p> : null}
        {detail ? <p className="break-words opacity-80">{detail}</p> : null}
        {children ? (
          <div className="flex flex-wrap gap-2">{children}</div>
        ) : null}
      </div>
    </AlertDescription>
  </Alert>
);
