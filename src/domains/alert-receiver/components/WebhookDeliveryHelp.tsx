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
          X-Neutree-Signature: t=&lt;unix&gt;,v1=&lt;hex(HMAC-SHA256(secret, t +
          "." + body))&gt;
        </code>
      </AlertDescription>
    </Alert>
  );
}
