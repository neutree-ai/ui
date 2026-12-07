import { FolderInput } from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { InboxImportDialog } from "@/domains/model-registry/components/InboxImportDialog";
import type { InboxEntryPoint } from "@/domains/model-registry/lib/model-registry-inbox";
import type { ModelRegistry } from "@/domains/model-registry/types";
import { useTranslation } from "@/foundation/lib/i18n";

const DISABLED_REASON: Partial<Record<InboxEntryPoint["kind"], string>> = {
  registryUnavailable: "model_registries.inbox.registryUnavailable",
  inboxUnavailable: "model_registries.inbox.unavailable.title",
};

/** The "Import from inbox" button on a registry page, and its dialog. */
export const InboxImportAction = ({
  workspace,
  registry,
  entry,
}: {
  workspace: string;
  registry: ModelRegistry;
  entry: InboxEntryPoint;
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  if (entry.kind === "hidden") return null;

  const disabledReason = DISABLED_REASON[entry.kind];

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        disabled={entry.kind !== "available"}
        title={disabledReason && t(disabledReason)}
        data-testid="inbox-import-open"
      >
        <FolderInput className="mr-1.5 h-4 w-4" />
        {t("model_registries.inbox.action")}
      </Button>
      {entry.kind === "available" ? (
        <InboxImportDialog
          open={open}
          onOpenChange={setOpen}
          workspace={workspace}
          registry={registry}
        />
      ) : null}
    </>
  );
};

/** Why the inbox cannot be used, said where the import is offered. */
export const InboxUnavailableNotice = ({
  entry,
}: {
  entry: InboxEntryPoint;
}) => {
  const { t } = useTranslation();

  if (entry.kind !== "inboxUnavailable") return null;

  return (
    <Alert variant="warning" data-testid="inbox-unavailable-notice">
      <AlertTitle>{t("model_registries.inbox.unavailable.title")}</AlertTitle>
      <AlertDescription>
        <div className="space-y-1">
          <p className="break-words text-xs">
            {entry.message ?? t("model_registries.inbox.unavailable.noMessage")}
          </p>
          <p className="text-xs">
            {t("model_registries.inbox.unavailable.hint")}
          </p>
        </div>
      </AlertDescription>
    </Alert>
  );
};
