import { useNotification } from "@refinedev/core";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useApiKeyQuotaReset } from "@/domains/api-key/hooks/use-api-key-quota-reset";
import { rotateResetErrorMessage } from "@/domains/api-key/lib/api-key-rotate-reset";
import { ConfirmDialog } from "@/foundation/scene/ConfirmDialog";

/** The whole key's overall quota, every limited model, or one model. */
type QuotaResetTarget =
  | { kind: "key" }
  | { kind: "all" }
  | { kind: "model"; model: string };

/** A button that resets the current period's token usage after confirmation. */
export function QuotaResetAction({
  apiKeyId,
  target,
  onReset,
}: {
  apiKeyId: string;
  target: QuotaResetTarget;
  onReset?: () => unknown;
}) {
  const { t } = useTranslation();
  const { open: openNotification } = useNotification();
  const resetQuota = useApiKeyQuotaReset();
  const [open, setOpen] = useState(false);
  const textKeys = `api_keys.quotaReset.${target.kind}`;
  const model = target.kind === "model" ? target.model : undefined;

  const confirm = async () => {
    try {
      await resetQuota(apiKeyId, model);
      openNotification?.({
        type: "success",
        message: t("api_keys.quotaReset.success"),
      });
      await onReset?.();
    } catch (cause) {
      openNotification?.({
        type: "error",
        message: rotateResetErrorMessage(
          t,
          cause,
          "api_keys.quotaReset.failed",
        ),
      });
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title={t(`${textKeys}.title`, { model })}
      description={t(`${textKeys}.description`, { model })}
      okText={t("api_keys.quotaReset.confirm")}
      cancelText={t("buttons.cancel")}
      onConfirm={confirm}
      content={
        <Alert variant="warning">
          <AlertDescription>
            {t("api_keys.quotaReset.groupPoolWarning")}
          </AlertDescription>
        </Alert>
      }
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-7 px-2 text-xs"
        aria-label={
          target.kind === "model"
            ? t("api_keys.quotaReset.resetModelLabel", { model })
            : undefined
        }
      >
        <RotateCcw className="mr-1 h-3.5 w-3.5" />
        {t(`${textKeys}.action`)}
      </Button>
    </ConfirmDialog>
  );
}
