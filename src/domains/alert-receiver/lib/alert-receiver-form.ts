import {
  alertReceiverWorkspace,
  isAlertReceiverEnabled,
  otherMatchLabels,
  WORKSPACE_LABEL,
} from "@/domains/alert-receiver/lib/alert-receiver";
import type {
  AlertReceiver,
  AlertReceiverSpec,
} from "@/domains/alert-receiver/types";
import { ALL_WORKSPACES } from "@/foundation/hooks/use-workspace";
import { isBlankOrWholeNumber, parseHttpUrl } from "@/foundation/role/validate";
import { getApiErrorCode } from "@/foundation/scene/api-error-code";
import { isDuplicateNameError } from "@/foundation/scene/error-message";
import type { Metadata } from "@/foundation/types/basic-types";

export const DEFAULT_TIMEOUT_SECONDS = 10;
const MIN_TIMEOUT_SECONDS = 1;
const MAX_TIMEOUT_SECONDS = 60;

/** Standard Webhooks secret: the prefix, then the base64 of the key. */
const SECRET_PREFIX = "whsec_";
const SECRET_BYTES = 32;
const BASE64_PATTERN =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** Form shape. Paths match the stored record wherever the meaning is the same. */
export type AlertReceiverFormValues = {
  metadata: Metadata;
  /** Not stored: `spec.match_labels.workspace`, or `ALL_WORKSPACES` for none. */
  match_workspace: string;
  spec: {
    enabled: boolean;
    /** Blank until chosen or preselected. */
    locale: string;
    webhook: {
      url: string;
      secret: string;
      timeout_seconds: string;
      ca_cert: string;
      insecure_skip_verify: boolean;
    };
    /** The labels other than the workspace. */
    match_labels: Record<string, string>;
  };
};

/** Whether the Workspace select names one workspace rather than all of them. */
export const isOneWorkspace = (value: string | undefined): value is string =>
  !!value && value !== ALL_WORKSPACES;

export const emptyAlertReceiverFormValues = (): AlertReceiverFormValues => ({
  metadata: { name: "", display_name: "" } as Metadata,
  match_workspace: ALL_WORKSPACES,
  spec: {
    enabled: true,
    locale: "",
    webhook: {
      url: "",
      secret: "",
      timeout_seconds: "",
      ca_cert: "",
      insecure_skip_verify: false,
    },
    match_labels: {},
  },
});

export function toAlertReceiverFormValues(
  record: AlertReceiver,
): AlertReceiverFormValues {
  const timeout = record.spec?.webhook?.timeout_seconds;
  return {
    metadata: {
      ...record.metadata,
      display_name: record.metadata?.display_name ?? "",
    },
    match_workspace: alertReceiverWorkspace(record.spec) ?? ALL_WORKSPACES,
    spec: {
      enabled: isAlertReceiverEnabled(record.spec),
      locale: record.spec?.locale ?? "",
      webhook: {
        url: record.spec?.webhook?.url ?? "",
        // Masked on read; blank means "keep the stored secret".
        secret: "",
        timeout_seconds: timeout ? String(timeout) : "",
        ca_cert: record.spec?.webhook?.ca_cert ?? "",
        insecure_skip_verify:
          record.spec?.webhook?.insecure_skip_verify ?? false,
      },
      match_labels: otherMatchLabels(record.spec?.match_labels),
    },
  };
}

/** The whole spec: PATCH replaces it, so every kept value is sent. */
function toAlertReceiverSpec(
  values: AlertReceiverFormValues,
): AlertReceiverSpec {
  const { webhook, enabled, locale } = values.spec;
  const hook: AlertReceiverSpec["webhook"] = { url: webhook.url.trim() };
  // Blank = keep the stored secret (the database trigger keeps it when none is sent).
  const secret = webhook.secret.trim();
  if (secret) hook.secret = secret;
  const timeout = webhook.timeout_seconds.trim();
  if (timeout) hook.timeout_seconds = Number(timeout);
  // Both are stored values, not secrets: an emptied one is left out to clear it.
  if (webhook.ca_cert.trim()) hook.ca_cert = webhook.ca_cert;
  if (webhook.insecure_skip_verify) hook.insecure_skip_verify = true;

  // "All" writes no workspace label, so global alerts match too.
  const labels = {
    ...otherMatchLabels(values.spec.match_labels),
    ...(isOneWorkspace(values.match_workspace)
      ? { [WORKSPACE_LABEL]: values.match_workspace }
      : {}),
  };
  return {
    type: "webhook",
    enabled,
    locale,
    webhook: hook,
    // No labels: every alert.
    match_labels: Object.keys(labels).length ? labels : null,
  };
}

/**
 * Create sends a new record; a receiver is global, so metadata carries no
 * workspace. Edit sends the loaded metadata back with the display name changed
 * (PATCH replaces metadata whole) and the new spec.
 */
export function toAlertReceiverPayload(
  values: AlertReceiverFormValues,
  action: "create" | "edit",
): Partial<AlertReceiver> {
  const spec = toAlertReceiverSpec(values);
  const displayName = values.metadata.display_name?.trim() ?? "";
  if (action === "edit") {
    const { workspace: _workspace, ...metadata } = values.metadata;
    return {
      metadata: { ...metadata, display_name: displayName } as Metadata,
      spec,
    };
  }
  const metadata = {
    name: values.metadata.name.trim(),
    display_name: displayName,
  } as Metadata;
  return { api_version: "v1", kind: "AlertReceiver", metadata, spec };
}

/** A new random Standard Webhooks secret: `whsec_` and 32 random bytes in base64. */
export function generateWebhookSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(SECRET_BYTES));
  return SECRET_PREFIX + btoa(String.fromCharCode(...bytes));
}

/** Blank (no signing, or keep on edit), or `whsec_` and a base64 key (code 10343). Returns the message key. */
export function validateWebhookSecret(value: string): string | undefined {
  const secret = value.trim();
  if (!secret) return undefined;
  const key = secret.startsWith(SECRET_PREFIX)
    ? secret.slice(SECRET_PREFIX.length)
    : "";
  return key && BASE64_PATTERN.test(key)
    ? undefined
    : "alert_receivers.validation.secretFormat";
}

/** The workspace has its own field, so the free-form labels must not repeat it. Returns the message key. */
export function validateMatchLabels(
  labels: Record<string, string> | null | undefined,
): string | undefined {
  return labels && WORKSPACE_LABEL in labels
    ? "alert_receivers.validation.matchLabelsWorkspace"
    : undefined;
}

/**
 * An http(s) URL with a host, as the API requires (codes 10340 and 10341).
 * Returns the message key of the problem.
 */
export function validateWebhookUrl(url: string): string | undefined {
  const value = url.trim();
  if (!value) return "alert_receivers.validation.urlRequired";
  // The API's own check: a scheme and at least one host character.
  if (!/^https?:\/\/[^/?#]+/i.test(value)) {
    return "alert_receivers.validation.urlScheme";
  }
  return parseHttpUrl(value) instanceof URL
    ? undefined
    : "alert_receivers.validation.urlInvalid";
}

/**
 * Required (code 10368); once the server's list is known, one of its codes
 * (code 10367). Returns the message key.
 */
export function validateLocale(
  value: string,
  available: string[] | undefined,
): string | undefined {
  if (!value) return "alert_receivers.validation.localeRequired";
  return available && !available.includes(value)
    ? "alert_receivers.validation.localeUnavailable"
    : undefined;
}

/** Blank uses the default; otherwise a whole number of seconds from 1 to 60. Returns the message key. */
export function validateTimeoutSeconds(value: string): string | undefined {
  return isBlankOrWholeNumber(value, {
    min: MIN_TIMEOUT_SECONDS,
    max: MAX_TIMEOUT_SECONDS,
  })
    ? undefined
    : "alert_receivers.validation.timeoutRange";
}

/** Server error codes of `validate_alert_receiver_spec` and the proxy → form field and message key. */
const ALERT_RECEIVER_ERRORS: Record<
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
    message: "alert_receivers.validation.secretFormat",
  },
  "10344": {
    field: "spec.match_labels",
    message: "alert_receivers.validation.matchLabelsInvalid",
  },
  "10365": {
    field: "spec.webhook.ca_cert",
    message: "common.tls.pemInvalid",
  },
  "10367": {
    field: "spec.locale",
    message: "alert_receivers.validation.localeUnavailable",
  },
  "10368": {
    field: "spec.locale",
    message: "alert_receivers.validation.localeRequired",
  },
};

/** The form field and message key of a failed save, when it is about one field. */
export const alertReceiverSaveError = (
  error: unknown,
): { field: string; message: string } | undefined =>
  ALERT_RECEIVER_ERRORS[getApiErrorCode(error) ?? ""] ??
  (isDuplicateNameError(error)
    ? {
        field: "metadata.name",
        message: "alert_receivers.validation.nameTaken",
      }
    : undefined);
