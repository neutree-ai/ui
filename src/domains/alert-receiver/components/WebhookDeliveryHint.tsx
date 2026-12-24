import { useTranslation } from "@/foundation/lib/i18n";
import { InfoHint } from "@/foundation/scene/InfoHint";

/** What a webhook receives, so the person setting it up can write the handler. */
export function WebhookDeliveryHint() {
  const { t } = useTranslation();
  return (
    <InfoHint
      label={t("alert_receivers.help.label")}
      testId="alert-receiver-delivery-hint"
    >
      <p>{t("alert_receivers.help.payload")}</p>
      <p>{t("alert_receivers.help.headers")}</p>
      <p>{t("alert_receivers.help.signature")}</p>
      <code className="block rounded bg-muted px-2 py-1 font-mono [overflow-wrap:anywhere]">
        webhook-signature: v1,&lt;base64(HMAC-SHA256(key, id + "." + timestamp +
        "." + body))&gt;
      </code>
    </InfoHint>
  );
}
