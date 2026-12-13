import {
  DEFAULT_TIMEOUT_SECONDS,
  isAlertReceiverEnabled,
  isGlobalReceiver,
} from "@/domains/alert-receiver/lib/alert-receiver-form";
import type { AlertReceiver } from "@/domains/alert-receiver/types";
import { type DetailField, field } from "@/foundation/scene/detail-field";

type Field = DetailField<AlertReceiver>;

/** The receiver's workspace, or the global scope when it has none. */
const receiverScopeLabel = (
  receiver: AlertReceiver,
  t: (key: string) => string,
): string =>
  isGlobalReceiver(receiver)
    ? t("alert_receivers.scopes.global")
    : (receiver.metadata.workspace ?? "");

/** What the list shows for a receiver, beyond the shared metadata columns. */
export const alertReceiverRowView = (
  receiver: AlertReceiver,
  t: (key: string) => string,
) => ({
  displayName: receiver.metadata.display_name?.trim() ?? "",
  scope: receiverScopeLabel(receiver, t),
  url: receiver.spec?.webhook?.url ?? "",
  matchLabels: receiver.spec?.match_labels ?? {},
  enabled: isAlertReceiverEnabled(receiver.spec),
});

export const alertReceiverHeaderFields: Field[] = [
  field("common.fields.name", (receiver) => receiver.metadata.name),
  field("alert_receivers.fields.enabled", (receiver) =>
    isAlertReceiverEnabled(receiver.spec),
  ),
  field("alert_receivers.fields.scope", receiverScopeLabel),
];

export const alertReceiverWebhookFields: Field[] = [
  field(
    "alert_receivers.fields.url",
    (receiver) => receiver.spec?.webhook?.url,
    {
      span: 2,
    },
  ),
  field("alert_receivers.fields.timeout", (receiver, t) => {
    const stored = receiver.spec?.webhook?.timeout_seconds;
    return stored
      ? t("alert_receivers.values.seconds", { count: stored })
      : t("alert_receivers.values.secondsDefault", {
          count: DEFAULT_TIMEOUT_SECONDS,
        });
  }),
];

export const alertReceiverRoutingFields: Field[] = [
  field("alert_receivers.fields.receives", (receiver, t) =>
    isGlobalReceiver(receiver)
      ? t("alert_receivers.values.receivesGlobal")
      : t("alert_receivers.values.receivesWorkspace", {
          workspace: receiver.metadata.workspace,
        }),
  ),
  field(
    "alert_receivers.fields.matchLabels",
    (receiver, t) => {
      const labels = receiver.spec?.match_labels;
      return labels && Object.keys(labels).length
        ? labels
        : t("alert_receivers.values.matchAll");
    },
    { span: 2 },
  ),
];
