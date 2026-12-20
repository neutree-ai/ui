import { describe, expect, it } from "vitest";
import type { AlertReceiver } from "@/domains/alert-receiver/types";
import {
  emptyAlertReceiverFormValues,
  generateWebhookSecret,
  toAlertReceiverFormValues,
  toAlertReceiverPayload,
  validateMatchLabels,
  validateTimeoutSeconds,
  validateWebhookSecret,
  validateWebhookUrl,
} from "./alert-receiver-form";

const ALL = "_all_";

const makeReceiver = (
  overrides: Partial<AlertReceiver["spec"]> = {},
): AlertReceiver => ({
  id: 3,
  api_version: "v1",
  kind: "AlertReceiver",
  metadata: {
    name: "ops",
    display_name: "On-call",
    workspace: null,
    deletion_timestamp: null,
    creation_timestamp: "2026-12-01T00:00:00Z",
    update_timestamp: "2026-12-01T00:00:00Z",
    labels: {},
    annotations: {},
  },
  spec: {
    type: "webhook",
    enabled: false,
    webhook: { url: "https://hooks.example.com/a", timeout_seconds: 30 },
    match_labels: { workspace: "team-a", severity: "critical" },
    ...overrides,
  },
  status: { phase: "Disabled" },
});

describe("alert receiver form conversion", () => {
  it("an untouched edit sends the stored spec and metadata back, without a workspace", () => {
    const stored = makeReceiver();
    const payload = toAlertReceiverPayload(
      toAlertReceiverFormValues(stored),
      "edit",
    );
    const { workspace: _workspace, ...metadata } = stored.metadata;
    expect(payload).toEqual({ metadata, spec: stored.spec });
  });

  it("splits the workspace label into the Workspace select and keeps it out of the free-form labels", () => {
    const values = toAlertReceiverFormValues(makeReceiver());
    expect(values.match_workspace).toBe("team-a");
    expect(values.spec.match_labels).toEqual({ severity: "critical" });

    expect(
      toAlertReceiverFormValues(makeReceiver({ match_labels: null }))
        .match_workspace,
    ).toBe(ALL);
  });

  it("an edit leaves out a blank secret so the stored one is kept, and sends a typed one", () => {
    const values = toAlertReceiverFormValues(makeReceiver());
    expect(
      toAlertReceiverPayload(values, "edit").spec?.webhook,
    ).not.toHaveProperty("secret");

    values.spec.webhook.secret = "whsec_c2VjcmV0";
    expect(toAlertReceiverPayload(values, "edit").spec?.webhook.secret).toBe(
      "whsec_c2VjcmV0",
    );
  });

  it("an edit never sends a workspace in metadata", () => {
    const stored = makeReceiver();
    const values = toAlertReceiverFormValues({
      ...stored,
      metadata: { ...stored.metadata, workspace: "team-a" },
    });
    expect(toAlertReceiverPayload(values, "edit").metadata).not.toHaveProperty(
      "workspace",
    );
  });

  it.each([
    {
      workspace: "team-a",
      labels: { severity: "critical", workspace: "team-a" },
    },
    { workspace: ALL, labels: { severity: "critical" } },
  ])(
    "create with workspace $workspace writes match labels $labels",
    ({ workspace, labels }) => {
      const values = emptyAlertReceiverFormValues();
      values.match_workspace = workspace;
      values.metadata.name = " ops ";
      values.spec.webhook.url = " https://hooks.example.com ";
      values.spec.match_labels = { severity: "critical" };

      expect(toAlertReceiverPayload(values, "create")).toEqual({
        api_version: "v1",
        kind: "AlertReceiver",
        metadata: { name: "ops", display_name: "" },
        spec: {
          type: "webhook",
          enabled: true,
          webhook: { url: "https://hooks.example.com" },
          match_labels: labels,
        },
      });
    },
  );

  it("sends null match labels for all workspaces and no other label", () => {
    const values = toAlertReceiverFormValues(makeReceiver());
    values.match_workspace = ALL;
    values.spec.match_labels = {};
    expect(
      toAlertReceiverPayload(values, "edit").spec?.match_labels,
    ).toBeNull();
  });
});

describe("webhook secret", () => {
  it("generates whsec_ and 32 random bytes in base64, which it accepts", () => {
    const secret = generateWebhookSecret();
    expect(secret).toMatch(/^whsec_[A-Za-z0-9+/]{43}=$/);
    expect(atob(secret.slice("whsec_".length))).toHaveLength(32);
    expect(validateWebhookSecret(secret)).toBeUndefined();
    expect(generateWebhookSecret()).not.toBe(secret);
  });

  it.each([
    { value: "", error: undefined },
    { value: "whsec_c2VjcmV0LWtleQ==", error: undefined },
    { value: "c2VjcmV0LWtleQ==", error: "secretFormat" },
    { value: "whsec_", error: "secretFormat" },
    { value: "whsec_not base64!", error: "secretFormat" },
    { value: "whsec_abc", error: "secretFormat" },
  ])("'$value' -> $error", ({ value, error }) => {
    expect(validateWebhookSecret(value)).toBe(
      error && `alert_receivers.validation.${error}`,
    );
  });
});

describe("alert receiver validation", () => {
  const key = (name: string) => `alert_receivers.validation.${name}`;

  it.each([
    { url: "", error: key("urlRequired") },
    { url: "hooks.example.com", error: key("urlScheme") },
    { url: "ftp://hooks.example.com", error: key("urlScheme") },
    { url: "https://", error: key("urlScheme") },
    { url: "http://hooks example.com", error: key("urlInvalid") },
    { url: "http://hooks.example.com:8080/a?b=c", error: undefined },
  ])("url '$url' -> $error", ({ url, error }) => {
    expect(validateWebhookUrl(url)).toBe(error);
  });

  it.each([
    { value: "", error: undefined },
    { value: "1", error: undefined },
    { value: "60", error: undefined },
    { value: "0", error: key("timeoutRange") },
    { value: "61", error: key("timeoutRange") },
    { value: "1.5", error: key("timeoutRange") },
  ])("timeout '$value' -> $error", ({ value, error }) => {
    expect(validateTimeoutSeconds(value)).toBe(error);
  });

  it("refuses a workspace key among the free-form labels", () => {
    expect(validateMatchLabels({ workspace: "a" })).toBe(
      key("matchLabelsWorkspace"),
    );
    expect(validateMatchLabels({ severity: "critical" })).toBeUndefined();
    expect(validateMatchLabels(null)).toBeUndefined();
  });
});
