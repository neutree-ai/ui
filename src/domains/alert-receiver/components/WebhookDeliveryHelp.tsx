import { Info } from "lucide-react";
import { useTranslation } from "@/foundation/lib/i18n";

/** What a webhook receives, so the person setting it up can write the handler. */
export function WebhookDeliveryHelp() {
  const { t } = useTranslation();
  return (
    <div className="flex gap-3 rounded-md border border-[var(--nt-stroke-neutral-trans-2)] bg-[var(--nt-fill-neutral-opaque-1)] p-3 text-sm text-[var(--nt-text-neutral-secondary)]">
      <Info className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="space-y-1.5">
        <p>{t("alert_receivers.help.payload")}</p>
        <p>{t("alert_receivers.help.headers")}</p>
        <p>{t("alert_receivers.help.signature")}</p>
        <code className="block rounded bg-muted px-2 py-1 font-mono text-xs [overflow-wrap:anywhere]">
          X-Neutree-Signature: t=&lt;unix&gt;,v1=&lt;hex(HMAC-SHA256(secret, t +
          "." + body))&gt;
        </code>
      </div>
    </div>
  );
}
