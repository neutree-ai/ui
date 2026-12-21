import type { AlertReceiver } from "@/domains/alert-receiver/types";

/**
 * A stored, disabled webhook receiver "ops" for workspace "team-a" and
 * critical alerts; `spec` fields replace the default ones.
 */
export const makeReceiver = (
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
    locale: "en-US",
    webhook: { url: "https://hooks.example.com/a", timeout_seconds: 30 },
    match_labels: { workspace: "team-a", severity: "critical" },
    ...overrides,
  },
  status: { phase: "Disabled" },
});
