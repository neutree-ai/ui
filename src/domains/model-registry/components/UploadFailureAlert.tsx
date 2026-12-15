import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ModelReferenceList } from "@/domains/model-registry/components/ModelReferenceList";
import { RegistryProblemList } from "@/domains/model-registry/components/RegistryProblemList";
import {
  type UploadFailure,
  uploadFailureKey,
} from "@/domains/model-registry/lib/model-upload";
import { useTranslation } from "@/foundation/lib/i18n";

/** A stopped upload: its summary, what the server listed, and its message. */
export const UploadFailureAlert = ({
  failure,
  tone,
  children,
}: {
  failure: UploadFailure;
  tone: "warning" | "destructive";
  /** Actions shown under the message. */
  children?: ReactNode;
}) => {
  const { t } = useTranslation();

  return (
    <Alert variant={tone} data-testid={`upload-failure-${failure.kind}`}>
      <AlertTitle>{t(uploadFailureKey(failure.kind))}</AlertTitle>
      <AlertDescription>
        <div className="space-y-2 text-xs">
          <RegistryProblemList problems={failure.problems} tone="error" />
          <ModelReferenceList references={failure.references} />
          {failure.detail ? (
            <p className="break-words opacity-80">{failure.detail}</p>
          ) : null}
          {children ? (
            <div className="flex flex-wrap gap-2">{children}</div>
          ) : null}
        </div>
      </AlertDescription>
    </Alert>
  );
};
