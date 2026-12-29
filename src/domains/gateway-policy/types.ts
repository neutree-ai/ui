export type TargetKind = "endpoint" | "external-endpoint";
export type PolicyScope =
  | { scope_type: "global" }
  | { scope_type: "workspace"; workspace: string }
  | {
      scope_type: "route";
      workspace: string;
      target_kind: TargetKind;
      target_name: string;
    };

export type Stage = "ingress" | "request" | "response" | "response_stream";

export type FailMode = "open" | "close";
export type PiiType = "email" | "credit_card" | "cn_phone" | "cn_id_card";
export type GuardrailConfig = {
  keywords?: string[];
  keyword_action?: "deny" | "audit";
  deny_message?: string;
  pii_types?: PiiType[];
  pii_action?: "mask" | "audit";
};
export type BuiltinItem = { id: string; fail_mode: FailMode } & (
  | {
      builtin: "header_modifier";
      config: { headers: { name: string; value: string }[] };
    }
  | { builtin: "system_prompt"; config: { prefix: string } }
  | { builtin: "content_guardrail"; config: GuardrailConfig }
);
export type ExternalCallout = {
  builtin?: never;
  params?: Record<string, unknown>;
  id: string;
  url: string;
  readonly has_credential?: boolean;
  credential?: string;
  clear_credential?: boolean;
  credential_header?: string;
  required_revision?: string;
  input?: "" | "metadata" | "conversation";
  fail_mode?: FailMode;
  timeout_ms?: number;
  max_inflight?: number;
  max_request_bytes?: number;
  on_oversize?: "" | "reject" | "truncate";
  forward_headers?: string[];
  write_headers?: string[];
  allowed_audit_tag_keys?: string[];
  allow_mutations?: string[];
  inspect_blocks?: string[];
  window_bytes?: number;
  window_max_wait_ms?: number;
  holdback_bytes?: number;
  context_tail_bytes?: number;
  max_buffer_bytes?: number;
};

export type IntentItem = BuiltinItem | ExternalCallout;
export type PolicyChain<T = IntentItem> = Record<Stage, T[]>;
type ReadItem =
  | BuiltinItem
  | Omit<ExternalCallout, "credential" | "clear_credential">;
export type GatewayPolicy = PolicyScope & {
  id: number;
  chain: PolicyChain<ReadItem>;
  created_at: string;
  updated_at: string;
};
export type EffectivePolicies = {
  stages: Record<Stage, { scope: PolicyScope["scope_type"]; count: number }[]>;
};
