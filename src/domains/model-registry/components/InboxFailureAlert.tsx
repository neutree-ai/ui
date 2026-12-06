import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { InboxProblemList } from "@/domains/model-registry/components/InboxProblemList";
import { ReferenceList } from "@/domains/model-registry/components/ModelDeleteDialog";
import {
  type InboxFailure,
  inboxFailureKey,
} from "@/domains/model-registry/lib/model-registry-inbox";
import { useTranslation } from "@/foundation/lib/i18n";

/** A failed inbox call: its summary, what the server listed, and its message. */
export const InboxFailureAlert = ({
  failure,
  testId,
  children,
}: {
  failure: InboxFailure;
  testId: string;
  /** Actions shown under the message. */
  children?: ReactNode;
}) => {
  const { t } = useTranslation();

  return (
    <Alert
      variant={failure.kind === "already_exists" ? "warning" : "destructive"}
      data-testid={testId}
    >
      <AlertTitle>{t(inboxFailureKey(failure.kind))}</AlertTitle>
      <AlertDescription>
        <div className="space-y-2 text-xs">
          <InboxProblemList problems={failure.problems} tone="error" />
          <ReferenceList references={failure.references} />
          {failure.kind === "storage_permission_denied" ? (
            <p>{t("model_registries.inbox.status.checkNfs")}</p>
          ) : null}
          <p className="break-words opacity-80">{failure.detail}</p>
          {children}
        </div>
      </AlertDescription>
    </Alert>
  );
};
