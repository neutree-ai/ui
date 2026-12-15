import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ModelReferenceList } from "@/domains/model-registry/components/ModelReferenceList";
import { RegistryProblemList } from "@/domains/model-registry/components/RegistryProblemList";
import {
  type InboxFailure,
  inboxFailureKey,
  inboxFailureView,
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
  const view = inboxFailureView(failure.kind);

  return (
    <Alert variant={view.tone} data-testid={testId}>
      <AlertTitle>{t(inboxFailureKey(failure.kind))}</AlertTitle>
      <AlertDescription>
        <div className="space-y-2 text-xs">
          <RegistryProblemList problems={failure.problems} tone="error" />
          <ModelReferenceList references={failure.references} />
          {view.showsExportHint ? (
            <p>{t("model_registries.inbox.status.checkNfs")}</p>
          ) : null}
          <p className="break-words opacity-80">{failure.detail}</p>
          {children}
        </div>
      </AlertDescription>
    </Alert>
  );
};
