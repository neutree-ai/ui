import { Alert, AlertDescription } from "@/components/ui/alert";
import { useTranslation } from "@/foundation/lib/i18n";

/** What a webhook receives, so the person setting it up can write the handler. */
export function WebhookDeliveryHelp() {
  const { t } = useTranslation();
  return (
    <Alert>
      <AlertDescription className="space-y-1.5">
        <p>{t("alert_receivers.help.payload")}</p>
        <p>{t("alert_receivers.help.headers")}</p>
        <p>{t("alert_receivers.help.signature")}</p>
        <code className="block rounded bg-muted px-2 py-1 font-mono text-xs [overflow-wrap:anywhere]">
          webhook-signature: v1,&lt;base64(HMAC-SHA256(key, id + "." + timestamp
          + "." + body))&gt;
        </code>
      </AlertDescription>
    </Alert>
  );
}
