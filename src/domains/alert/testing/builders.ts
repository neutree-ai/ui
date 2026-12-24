import type { Alert } from "@/domains/alert/types";

/** A firing EndpointUnavailable alert of endpoint "chat" in workspace "team-a". */
export const makeAlert = (overrides: Partial<Alert> = {}): Alert => ({
  id: 42,
  fingerprint: "0123456789abcdef",
  workspace: "team-a",
  alertname: "EndpointUnavailable",
  labels: { workspace: "team-a", endpoint: "chat", severity: "critical" },
  annotations: { reason: "probe_failed", failures: "3" },
  state: "firing",
  starts_at: "2026-12-14T00:00:00Z",
  ends_at: "2026-12-14T01:00:00Z",
  last_received_at: "2026-12-14T00:30:00Z",
  stale_at: null,
  resolved_at: null,
  generator_url: "",
  source: "core:endpoint-unavailable",
  ...overrides,
});
