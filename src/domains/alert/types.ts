export const ALERT_STATES = ["firing", "stale", "resolved"] as const;

export type AlertState = (typeof ALERT_STATES)[number];

/** A row of `api.alerts`: a fact pushed by a sender, not a Kind. */
export type Alert = {
  id: number;
  /** 16 hex digits; one active (firing or stale) row per fingerprint. */
  fingerprint: string;
  /** labels.workspace; null for a global alert. */
  workspace: string | null;
  alertname: string;
  labels: Record<string, string>;
  annotations: Record<string, string>;
  state: AlertState;
  starts_at: string;
  /** While firing: when it goes stale unless refreshed. Once resolved: the end reported. */
  ends_at: string;
  last_received_at: string;
  stale_at: string | null;
  resolved_at: string | null;
  generator_url: string;
  /** "external" for the ingest API, "core:<rule>" for a built-in rule. */
  source: string;
};
