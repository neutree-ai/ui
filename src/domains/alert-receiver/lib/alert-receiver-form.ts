import type {
  AlertReceiver,
  AlertReceiverSpec,
} from "@/domains/alert-receiver/types";
import type { Metadata } from "@/foundation/types/basic-types";

export const DEFAULT_TIMEOUT_SECONDS = 10;
const MIN_TIMEOUT_SECONDS = 1;
const MAX_TIMEOUT_SECONDS = 60;

export type ReceiverScope = "workspace" | "global";

export type MatchLabelRow = { key: string; value: string };

/** Form shape. Paths match the stored record wherever the meaning is the same. */
export type AlertReceiverFormValues = {
  metadata: Metadata;
  /** Not stored: a receiver without a workspace is global. */
  scope: ReceiverScope;
  spec: {
    enabled: boolean;
    webhook: { url: string; secret: string; timeout_seconds: string };
    match_labels: MatchLabelRow[];
  };
};

export const emptyAlertReceiverFormValues = (
  workspace: string,
): AlertReceiverFormValues => ({
  metadata: { name: "", display_name: "", workspace } as Metadata,
  scope: "workspace",
  spec: {
    enabled: true,
    webhook: { url: "", secret: "", timeout_seconds: "" },
    match_labels: [],
  },
});

/** `spec.enabled` is stored as true when omitted; only an explicit false is off. */
export const isAlertReceiverEnabled = (
  spec: AlertReceiverSpec | null | undefined,
): boolean => spec?.enabled !== false;

/** A receiver without a workspace is global: it gets the alerts of every workspace. */
export const isGlobalReceiver = (receiver: Pick<AlertReceiver, "metadata">) =>
  !receiver.metadata?.workspace;

export function toAlertReceiverFormValues(
  record: AlertReceiver,
): AlertReceiverFormValues {
  const timeout = record.spec?.webhook?.timeout_seconds;
  return {
    metadata: {
      ...record.metadata,
      display_name: record.metadata?.display_name ?? "",
    },
    scope: isGlobalReceiver(record) ? "global" : "workspace",
    spec: {
      enabled: isAlertReceiverEnabled(record.spec),
      webhook: {
        url: record.spec?.webhook?.url ?? "",
        // Masked on read; blank means "keep the stored secret".
        secret: "",
        timeout_seconds: timeout ? String(timeout) : "",
      },
      match_labels: Object.entries(record.spec?.match_labels ?? {}).map(
        ([key, value]) => ({ key, value }),
      ),
    },
  };
}

const isBlankRow = (row: MatchLabelRow) => !row.key.trim() && !row.value;

/** The whole spec: PATCH replaces it, so every kept value is sent. */
function toAlertReceiverSpec(
  values: AlertReceiverFormValues,
): AlertReceiverSpec {
  const { webhook, enabled } = values.spec;
  const hook: AlertReceiverSpec["webhook"] = { url: webhook.url.trim() };
  // Blank = keep the stored secret (backfilled by the API on PATCH).
  if (webhook.secret) hook.secret = webhook.secret;
  const timeout = webhook.timeout_seconds.trim();
  if (timeout) hook.timeout_seconds = Number(timeout);

  const rows = values.spec.match_labels.filter((row) => !isBlankRow(row));
  return {
    type: "webhook",
    enabled,
    webhook: hook,
    match_labels: rows.length
      ? Object.fromEntries(rows.map((row) => [row.key.trim(), row.value]))
      : null,
  };
}

/**
 * Create sends a new record; a global one carries no workspace. Edit sends
 * the loaded metadata back with the display name changed (PATCH replaces
 * metadata whole) and the new spec.
 */
export function toAlertReceiverPayload(
  values: AlertReceiverFormValues,
  action: "create" | "edit",
): Partial<AlertReceiver> {
  const spec = toAlertReceiverSpec(values);
  const displayName = values.metadata.display_name?.trim() ?? "";
  if (action === "edit") {
    return {
      metadata: { ...values.metadata, display_name: displayName },
      spec,
    };
  }
  const metadata = {
    name: values.metadata.name.trim(),
    display_name: displayName,
    ...(values.scope === "workspace"
      ? { workspace: values.metadata.workspace }
      : {}),
  } as Metadata;
  return { api_version: "v1", kind: "AlertReceiver", metadata, spec };
}

type UrlError = "required" | "scheme" | "invalid";

/** An http(s) URL with a host, as the API requires (codes 10340 and 10341). */
export function validateWebhookUrl(url: string): UrlError | undefined {
  const value = url.trim();
  if (!value) return "required";
  if (!/^https?:\/\/[^/?#]+/i.test(value)) return "scheme";
  try {
    new URL(value);
  } catch {
    return "invalid";
  }
  return undefined;
}

/** Blank uses the default; otherwise a whole number of seconds from 1 to 60. */
export function validateTimeoutSeconds(value: string): "range" | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^\d+$/.test(trimmed)) return "range";
  const seconds = Number(trimmed);
  return seconds >= MIN_TIMEOUT_SECONDS && seconds <= MAX_TIMEOUT_SECONDS
    ? undefined
    : "range";
}

type MatchLabelError = "keyRequired" | "valueRequired" | "duplicate";

/** A row of the label matcher; a blank row is ignored on save. */
export function validateMatchLabel(
  rows: MatchLabelRow[],
  index: number,
): MatchLabelError | undefined {
  const row = rows[index];
  if (!row || isBlankRow(row)) return undefined;
  const key = row.key.trim();
  if (!key) return "keyRequired";
  if (!row.value) return "valueRequired";
  if (rows.findIndex((other) => other.key.trim() === key) !== index) {
    return "duplicate";
  }
  return undefined;
}

/** Server error codes of `validate_alert_receiver_spec` and the name index → form field and message key. */
export const ALERT_RECEIVER_ERRORS: Record<
  string,
  { field: string; message: string }
> = {
  "10340": {
    field: "spec.webhook.url",
    message: "alert_receivers.validation.urlRequired",
  },
  "10341": {
    field: "spec.webhook.url",
    message: "alert_receivers.validation.urlScheme",
  },
  "10342": {
    field: "spec.webhook.timeout_seconds",
    message: "alert_receivers.validation.timeoutRange",
  },
  "10343": {
    field: "spec.webhook.secret",
    message: "alert_receivers.validation.secretInvalid",
  },
  "10344": {
    field: "spec.match_labels",
    message: "alert_receivers.validation.matchLabelsInvalid",
  },
  // Unique (workspace, name), global receivers included.
  "23505": {
    field: "metadata.name",
    message: "alert_receivers.validation.nameTaken",
  },
};
