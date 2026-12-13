import {
  isAlertReceiverEnabled,
  isGlobalReceiver,
} from "@/domains/alert-receiver/lib/alert-receiver";
import { DEFAULT_TIMEOUT_SECONDS } from "@/domains/alert-receiver/lib/alert-receiver-form";
import type { AlertReceiver } from "@/domains/alert-receiver/types";
import { workspaceLabel } from "@/foundation/role/workspace-label";
import { type DetailField, field } from "@/foundation/scene/detail-field";

type Field = DetailField<AlertReceiver>;

/** The labels an alert must carry, or "all alerts in the scope" when none. */
export const alertReceiverMatchLabels = (
  receiver: AlertReceiver,
  t: (key: string) => string,
): Record<string, string> | string => {
  const labels = receiver.spec?.match_labels;
  return labels && Object.keys(labels).length
    ? labels
    : t("alert_receivers.values.matchAll");
};

export const alertReceiverHeaderFields: Field[] = [
  field("common.fields.name", (receiver) => receiver.metadata.name),
  field("alert_receivers.fields.enabled", (receiver) =>
    isAlertReceiverEnabled(receiver.spec),
  ),
  field("common.fields.workspace", (receiver, t) =>
    workspaceLabel(receiver.metadata.workspace, t),
  ),
];

export const alertReceiverWebhookFields: Field[] = [
  field(
    "alert_receivers.fields.url",
    (receiver) => receiver.spec?.webhook?.url,
    { span: 2 },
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
  field("alert_receivers.fields.matchLabels", alertReceiverMatchLabels, {
    span: 2,
  }),
];
