import type { PolicyItem, Stage } from "@/domains/gateway-policy/types";

export const stages: Stage[] = [
  "ingress",
  "request",
  "response",
  "response_stream",
];
export const stageCapacity = 4;
export const blocks = ["text", "thinking", "tool_use"];
export const listLimits = {
  forward_headers: 16,
  write_headers: 8,
  allowed_audit_tag_keys: 8,
};
export const limits = {
  max_inflight: 128,
  max_request_bytes: 262144,
  window_bytes: 16384,
  window_max_wait_ms: 2000,
  holdback_bytes: 4096,
  context_tail_bytes: 4096,
  max_buffer_bytes: 262144,
};
export const defaults: Record<keyof typeof limits, number> = {
  max_inflight: 64,
  max_request_bytes: 65536,
  window_bytes: 512,
  window_max_wait_ms: 250,
  holdback_bytes: 0,
  context_tail_bytes: 256,
  max_buffer_bytes: 65536,
};
export const streamFields = [
  "window_bytes",
  "window_max_wait_ms",
  "holdback_bytes",
  "context_tail_bytes",
  "max_buffer_bytes",
] as const;

function stageRules(stage: Stage) {
  const stream = stage === "response_stream";
  const output = stage === "response" || stream;
  return {
    stream,
    output,
    inputs:
      stage === "request"
        ? (["metadata", "conversation"] as const)
        : output
          ? (["conversation"] as const)
          : (["metadata"] as const),
    timeoutMax: stream ? 5000 : 10000,
    timeoutDefault: stream ? 300 : 500,
    mutations: output
      ? ["audit_tags", "text"]
      : stage === "request"
        ? [
            "audit_tags",
            "set_headers",
            "model",
            "messages",
            "system_prompt_prefix",
          ]
        : ["audit_tags", "set_headers"],
  };
}

export function calloutView(stage: Stage, item: PolicyItem) {
  const rules = stageRules(stage);
  const input = item.input || rules.inputs[0];
  const mutations = item.allow_mutations ?? [];
  const choices = rules.mutations.map((name) => ({
    name,
    checked: mutations.includes(name),
    restricted:
      input !== "conversation" &&
      (name === "messages" || name === "system_prompt_prefix"),
  }));
  return {
    ...rules,
    serviceUrl: item.url,
    input,
    choices,
    mutations,
    effectiveBlocks: item.inspect_blocks?.length
      ? item.inspect_blocks
      : ["text"],
    failMode: item.fail_mode || "close",
    oversize: item.on_oversize || "reject",
    timeout: item.timeout_ms || rules.timeoutDefault,
    windowBytes: item.window_bytes || 512,
    wait: item.window_max_wait_ms || 250,
  };
}

export function credentialView(item: PolicyItem, initial?: PolicyItem) {
  const stored = initial?.has_credential;
  const changed =
    stored && (item.id !== initial.id || item.url !== initial.url);
  return {
    value: item.credential ?? "",
    stored,
    clearing: item.clear_credential,
    keep: stored && !item.clear_credential && !changed,
    warn: changed && !item.credential && !item.clear_credential,
  };
}

function validURL(value: string) {
  if (
    !/^https?:\/\/[^/\\\s]/i.test(value) ||
    /[?#\\\p{Cc}]|%(?![\da-f]{2})/iu.test(value)
  )
    return false;
  try {
    const { hostname } = new URL(value);
    return (
      !value.split("/")[2].includes("@") &&
      !!hostname &&
      !["0.0.0.0", "[::]", "[::ffff:0:0]"].includes(hostname)
    );
  } catch {
    return false;
  }
}

const bytes = new TextEncoder();

export function calloutErrors(
  stage: Stage,
  item: PolicyItem,
  otherIds: string[],
) {
  const errors: Partial<Record<keyof PolicyItem, string>> = {};
  const { id, url, credential, credential_header, inspect_blocks } = item;
  const view = calloutView(stage, item);
  if (
    !id ||
    id.trim() !== id ||
    bytes.encode(id).length > 64 ||
    /[\p{Cc}/#]/u.test(id)
  )
    errors.id = "id";
  else if (otherIds.includes(id)) errors.id = "duplicate";
  if (!validURL(url)) errors.url = "url";
  if (credential) {
    const encoded = bytes.encode(credential);
    if (
      encoded.length > 8192 ||
      !credential.trim() ||
      encoded.some((b) => (b < 0x20 && b !== 0x09) || b === 0x7f)
    )
      errors.credential = "credential";
  }
  if (
    credential_header &&
    !/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(credential_header)
  )
    errors.credential_header = "credential_header";
  if (!view.inputs.some((v) => v === view.input)) errors.input = "input";
  if (!["open", "close"].includes(view.failMode)) errors.fail_mode = "option";
  if (!["reject", "truncate"].includes(view.oversize))
    errors.on_oversize = "option";
  if (
    view.mutations.some(
      (m) => !view.choices.some((c) => c.name === m && !c.restricted),
    )
  )
    errors.allow_mutations = "mutation";
  if (inspect_blocks?.some((b) => !view.output || !blocks.includes(b)))
    errors.inspect_blocks = "option";
  for (const [key, max] of Object.entries({
    ...limits,
    timeout_ms: view.timeoutMax,
  })) {
    const value = item[key as keyof typeof limits | "timeout_ms"] ?? 0;
    if (!Number.isInteger(value) || value < 0 || value > max)
      errors[key as keyof PolicyItem] = "range";
  }
  if (item.window_bytes && item.window_bytes < 4)
    errors.window_bytes = "window";
  if (item.window_max_wait_ms && item.window_max_wait_ms < 10)
    errors.window_max_wait_ms = "wait";
  for (const key of Object.keys(listLimits) as (keyof typeof listLimits)[]) {
    if ((item[key]?.length ?? 0) > listLimits[key]) errors[key] = "list";
  }
  if (
    item.allowed_audit_tag_keys?.some(
      (k) => !k.trim() || bytes.encode(k).length > 64 || /[\r\n]/.test(k),
    )
  )
    errors.allowed_audit_tag_keys = "audit";
  return errors;
}
