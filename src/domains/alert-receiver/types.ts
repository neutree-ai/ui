import type { BaseStatus, Metadata } from "@/foundation/types/basic-types";

type AlertReceiverPhase =
  | "Pending"
  | "Ready"
  | "Disabled"
  | "Failed"
  | "Deleted";

export type AlertReceiverWebhook = {
  url: string;
  // Masked on read; omitted on update to keep the stored value.
  secret?: string;
  timeout_seconds?: number | null;
  // PEM CA bundle trusted besides the system roots.
  ca_cert?: string;
  insecure_skip_verify?: boolean;
};

export type AlertReceiverSpec = {
  type: "webhook";
  enabled?: boolean;
  /** BCP 47 code of one of the server's languages; the text of every alert sent. */
  locale: string;
  webhook: AlertReceiverWebhook;
  match_labels?: Record<string, string> | null;
};

export type AlertReceiver = {
  id: number;
  api_version: "v1";
  kind: "AlertReceiver";
  metadata: Metadata;
  spec: AlertReceiverSpec;
  status: BaseStatus<AlertReceiverPhase> | null;
};
