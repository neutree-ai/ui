import {
  alertReceiverWorkspace,
  alertReceiverWorkspaceText,
  isAlertReceiverEnabled,
  otherMatchLabels,
} from "@/domains/alert-receiver/lib/alert-receiver";
import { DEFAULT_TIMEOUT_SECONDS } from "@/domains/alert-receiver/lib/alert-receiver-form";
import type { AlertReceiver } from "@/domains/alert-receiver/types";
import { type DetailField, field } from "@/foundation/scene/detail-field";
import { tlsDetailFields } from "@/foundation/scene/tls-detail-fields";
import { ServerLocaleName } from "@/foundation/server-locale/ServerLocaleName";

type Field = DetailField<AlertReceiver>;

/** The labels other than the workspace an alert must carry, or "any" when none. */
export const alertReceiverMatchLabels = (
  receiver: AlertReceiver,
  t: (key: string) => string,
): Record<string, string> | string => {
  const labels = otherMatchLabels(receiver.spec?.match_labels);
  return Object.keys(labels).length
    ? labels
    : t("alert_receivers.values.matchAny");
};

export const alertReceiverHeaderFields: Field[] = [
  field("common.fields.name", (receiver) => receiver.metadata.name),
  field("alert_receivers.fields.enabled", (receiver) =>
    isAlertReceiverEnabled(receiver.spec),
  ),
  field("alert_receivers.fields.locale", {
    render: (receiver) => <ServerLocaleName code={receiver.spec?.locale} />,
  }),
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
  ...tlsDetailFields<AlertReceiver>((receiver) => receiver.spec?.webhook),
];

export const alertReceiverRoutingFields: Field[] = [
  field("common.fields.workspace", (receiver, t) =>
    alertReceiverWorkspaceText(receiver.spec, t),
  ),
  field("alert_receivers.fields.receives", (receiver, t) => {
    const workspace = alertReceiverWorkspace(receiver.spec);
    return workspace
      ? t("alert_receivers.values.receivesWorkspace", { workspace })
      : t("alert_receivers.values.receivesAll");
  }),
  field("alert_receivers.fields.matchLabels", alertReceiverMatchLabels, {
    span: 2,
  }),
];
