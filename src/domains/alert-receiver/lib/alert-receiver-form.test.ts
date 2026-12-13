import { describe, expect, it } from "vitest";
import type { AlertReceiver } from "@/domains/alert-receiver/types";
import {
  emptyAlertReceiverFormValues,
  toAlertReceiverFormValues,
  toAlertReceiverPayload,
  validateMatchLabel,
  validateTimeoutSeconds,
  validateWebhookUrl,
} from "./alert-receiver-form";

const makeReceiver = (
  overrides: Partial<AlertReceiver["spec"]> = {},
  workspace: string | null = "default",
): AlertReceiver => ({
  id: 3,
  api_version: "v1",
  kind: "AlertReceiver",
  metadata: {
    name: "ops",
    display_name: "On-call",
    workspace,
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
    match_labels: { severity: "critical" },
    ...overrides,
  },
  status: { phase: "Disabled" },
});

describe("alert receiver form conversion", () => {
  it("an untouched edit sends the stored spec and metadata back unchanged", () => {
    const stored = makeReceiver();
    const payload = toAlertReceiverPayload(
      toAlertReceiverFormValues(stored),
      "edit",
    );
    expect(payload).toEqual({ metadata: stored.metadata, spec: stored.spec });
  });

  it("an edit leaves out a blank secret so the stored one is kept, and sends a typed one", () => {
    const values = toAlertReceiverFormValues(makeReceiver());
    expect(
      toAlertReceiverPayload(values, "edit").spec?.webhook,
    ).not.toHaveProperty("secret");

    values.spec.webhook.secret = "s3cret";
    expect(toAlertReceiverPayload(values, "edit").spec?.webhook.secret).toBe(
      "s3cret",
    );
  });

  it.each([
    { scope: "workspace", workspace: "team-a" },
    { scope: "global", workspace: undefined },
  ] as const)(
    "create in $scope scope sends workspace $workspace",
    ({ scope, workspace }) => {
      const values = emptyAlertReceiverFormValues("team-a");
      values.scope = scope;
      values.metadata.name = " ops ";
      values.spec.webhook.url = " https://hooks.example.com ";
      values.spec.match_labels = [
        { key: "severity", value: "critical" },
        { key: "", value: "" },
      ];

      expect(toAlertReceiverPayload(values, "create")).toEqual({
        api_version: "v1",
        kind: "AlertReceiver",
        metadata: {
          name: "ops",
          display_name: "",
          ...(workspace ? { workspace } : {}),
        },
        spec: {
          type: "webhook",
          enabled: true,
          webhook: { url: "https://hooks.example.com" },
          match_labels: { severity: "critical" },
        },
      });
    },
  );

  it("opens a global receiver in the global scope and clears its matchers with null", () => {
    const values = toAlertReceiverFormValues(
      makeReceiver({ match_labels: null }, null),
    );
    expect(values.scope).toBe("global");
    expect(
      toAlertReceiverPayload(values, "edit").spec?.match_labels,
    ).toBeNull();
  });
});

describe("alert receiver validation", () => {
  it.each([
    { url: "", error: "required" },
    { url: "hooks.example.com", error: "scheme" },
    { url: "ftp://hooks.example.com", error: "scheme" },
    { url: "https://", error: "scheme" },
    { url: "http://hooks.example.com:8080/a?b=c", error: undefined },
  ])("url '$url' -> $error", ({ url, error }) => {
    expect(validateWebhookUrl(url)).toBe(error);
  });

  it.each([
    { value: "", error: undefined },
    { value: "1", error: undefined },
    { value: "60", error: undefined },
    { value: "0", error: "range" },
    { value: "61", error: "range" },
    { value: "1.5", error: "range" },
  ])("timeout '$value' -> $error", ({ value, error }) => {
    expect(validateTimeoutSeconds(value)).toBe(error);
  });

  it.each([
    { rows: [{ key: "", value: "" }], error: undefined },
    { rows: [{ key: "", value: "x" }], error: "keyRequired" },
    { rows: [{ key: "a", value: "" }], error: "valueRequired" },
    {
      rows: [
        { key: "a", value: "1" },
        { key: "a", value: "2" },
      ],
      error: "duplicate",
    },
  ])("label row $rows -> $error", ({ rows, error }) => {
    expect(validateMatchLabel(rows, rows.length - 1)).toBe(error);
  });
});
