import type { AlertReceiver } from "@/domains/alert-receiver/types";
import { fixtureMetadata } from "@/foundation/testing/visual-fixtures";

/** A ready webhook receiver for one workspace, with a signing secret. */
export const onCallReceiver: AlertReceiver = {
  id: 1,
  api_version: "v1",
  kind: "AlertReceiver",
  metadata: { ...fixtureMetadata("on-call"), display_name: "On-call team" },
  spec: {
    type: "webhook",
    enabled: true,
    locale: "en-US",
    webhook: {
      url: "https://hooks.example.com/alerts",
      secret: "******",
      timeout_seconds: 10,
    },
    match_labels: { workspace: "default", severity: "critical" },
  },
  status: { phase: "Ready", last_transition_time: "2026-05-30T10:00:00Z" },
};
