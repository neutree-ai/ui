import type { TFunction } from "i18next";
import { AlertDuration } from "@/domains/alert/components/AlertDuration";
import { AlertEndpointLink } from "@/domains/alert/components/AlertEndpointLink";
import { alertSource } from "@/domains/alert/lib/alert-display";
import type { Alert } from "@/domains/alert/types";
import Timestamp from "@/foundation/role/Timestamp";
import { type DetailField, field } from "@/foundation/scene/detail-field";

type Field = DetailField<Alert>;

const TIME_FORMAT = "YYYY-MM-DD HH:mm:ss";

const time = (label: string, read: (alert: Alert) => string | null): Field =>
  field(label, {
    render: (alert) => (
      <Timestamp timestamp={read(alert)} format={TIME_FORMAT} />
    ),
  });

/** The alert's workspace, or the global scope when it has none. */
export const alertWorkspaceLabel = (alert: Alert, t: TFunction): string =>
  alert.workspace ?? t("alerts.values.global");

/** The times that matter in the alert's state. */
const stateTimeFields = (alert: Alert): Field[] => {
  switch (alert.state) {
    case "firing":
      return [time("alerts.fields.staleAfter", (now) => now.ends_at)];
    case "stale":
      return [time("alerts.fields.staleAt", (now) => now.stale_at)];
    case "resolved":
      return [
        time("alerts.fields.endsAt", (now) => now.ends_at),
        time("alerts.fields.resolvedAt", (now) => now.resolved_at),
      ];
  }
};

const generatorUrl: Field = field(
  "alerts.fields.generatorUrl",
  {
    render: (alert) => (
      <a
        href={alert.generator_url}
        target="_blank"
        rel="noreferrer"
        className="text-primary underline-offset-4 [overflow-wrap:anywhere] hover:underline"
      >
        {alert.generator_url}
      </a>
    ),
  },
  { span: 2 },
);

/** Everything the API keeps about one alert, in the drawer's order. */
export const alertDetailFields = (alert: Alert): Field[] => [
  field("common.fields.workspace", alertWorkspaceLabel),
  field("alerts.fields.endpoint", {
    render: (now) => <AlertEndpointLink alert={now} />,
  }),
  field("alerts.fields.severity", (now) => now.labels?.severity),
  field("alerts.fields.source", (now, t) => {
    const source = alertSource(now.source);
    return t(source.key, source.values);
  }),
  time("alerts.fields.startsAt", (now) => now.starts_at),
  field("alerts.fields.duration", {
    render: (now) => <AlertDuration alert={now} />,
  }),
  time("alerts.fields.lastReceivedAt", (now) => now.last_received_at),
  ...stateTimeFields(alert),
  field("alerts.fields.fingerprint", (now) => now.fingerprint),
  ...(alert.generator_url ? [generatorUrl] : []),
  field("alerts.fields.labels", (now) => now.labels, { span: 2 }),
  field(
    "alerts.fields.annotations",
    {
      render: (now) => (
        <dl className="space-y-3">
          {Object.entries(now.annotations ?? {}).map(([key, value]) => (
            <div key={key}>
              <dt className="font-mono text-xs text-muted-foreground">{key}</dt>
              <dd className="mt-1 whitespace-pre-wrap font-normal [overflow-wrap:anywhere]">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      ),
    },
    { span: 2 },
  ),
];
