import { useNotification } from "@refinedev/core";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiKeySecret } from "@/domains/api-key/components/ApiKeySecret";
import { useApiKeyRotate } from "@/domains/api-key/hooks/use-api-key-rotate";
import { rotateResetErrorMessage } from "@/domains/api-key/lib/api-key-rotate-reset";
import { ConfirmDialog } from "@/foundation/scene/ConfirmDialog";

/**
 * Confirms regenerating a key's secret, then shows the new secret once. The
 * key keeps its id, so its usage and logs stay with it.
 */
export function RotateApiKeyDialog({
  apiKeyId,
  open,
  onOpenChange,
}: {
  apiKeyId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { open: openNotification } = useNotification();
  const rotate = useApiKeyRotate();
  const [secret, setSecret] = useState<string | null>(null);

  const confirm = async () => {
    try {
      const next = await rotate(apiKeyId);
      if (next) setSecret(next);
      else
        openNotification?.({
          type: "error",
          message: t("api_keys.rotate.missingSecret"),
        });
    } catch (cause) {
      openNotification?.({
        type: "error",
        message: rotateResetErrorMessage(t, cause, "api_keys.rotate.failed"),
      });
    }
  };

  return (
    <>
      <ConfirmDialog
        open={open}
        onOpenChange={onOpenChange}
        title={t("api_keys.rotate.confirmTitle")}
        description={t("api_keys.rotate.confirmDescription")}
        okText={t("api_keys.rotate.confirm")}
        cancelText={t("buttons.cancel")}
        okButtonVariant="destructive"
        onConfirm={confirm}
      />
      <Dialog
        open={secret !== null}
        onOpenChange={(next) => !next && setSecret(null)}
      >
        <DialogContent
          // The secret cannot be shown again, so only an explicit close ends it.
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>{t("api_keys.rotate.resultTitle")}</DialogTitle>
            <DialogDescription>
              {t("api_keys.rotate.resultDescription")}
            </DialogDescription>
          </DialogHeader>
          <Alert variant="success">
            <AlertDescription>{t("api_keys.rotate.success")}</AlertDescription>
          </Alert>
          <ApiKeySecret secret={secret} />
          <DialogFooter>
            <Button onClick={() => setSecret(null)} className="w-full">
              {t("buttons.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
