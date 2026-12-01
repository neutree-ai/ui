import { FolderInput } from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { InboxImportDialog } from "@/domains/model-registry/components/InboxImportDialog";
import { useInboxEntryPoint } from "@/domains/model-registry/hooks/use-registry-inbox";
import type { ModelRegistry } from "@/domains/model-registry/types";
import { useTranslation } from "@/foundation/lib/i18n";

type Props = { workspace: string; registry: ModelRegistry };

/** The "Import from inbox" button on a registry page, and its dialog. */
export const InboxImportAction = ({ workspace, registry }: Props) => {
  const { t } = useTranslation();
  const entry = useInboxEntryPoint(workspace, registry);
  const [open, setOpen] = useState(false);

  if (entry.kind === "hidden") return null;

  const disabledReason =
    entry.kind === "registryUnavailable"
      ? t("model_registries.inbox.registryUnavailable")
      : entry.kind === "inboxUnavailable"
        ? t("model_registries.inbox.unavailable.title")
        : undefined;

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        disabled={entry.kind !== "available"}
        title={disabledReason}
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
export const InboxUnavailableNotice = ({ workspace, registry }: Props) => {
  const { t } = useTranslation();
  const entry = useInboxEntryPoint(workspace, registry);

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
