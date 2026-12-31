import type { ExternalCallout, Stage } from "@/domains/gateway-policy/types";
import { bytes, headerToken, idError, validFieldValue } from "./validation";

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

// The draft survives stage changes. Only applicable fields participate in validation and saving.
export function stageCallout(stage: Stage, draft: ExternalCallout) {
  const rules = stageRules(stage);
  const item = { ...draft };
  if (!rules.output) delete item.inspect_blocks;
  if (!rules.stream) {
    for (const field of streamFields) delete item[field];
  }
  if (item.input && !rules.inputs.some((input) => input === item.input))
    delete item.input;
  return item;
}

export function calloutView(stage: Stage, item: ExternalCallout) {
  const rules = stageRules(stage);
  const input = item.input || rules.inputs[0];
  const mutations = item.allow_mutations ?? [];
  const choices = Array.from(
    new Set([...rules.mutations, ...mutations]),
    (name) => ({
      name,
      checked: mutations.includes(name),
      restricted: !rules.mutations.includes(name)
        ? "unsupportedMutation"
        : input !== "conversation" &&
            (name === "messages" || name === "system_prompt_prefix")
          ? "mutation"
          : null,
    }),
  );
  return {
    ...rules,
    serviceUrl: item.url,
    input,
    choices,
    mutations,
    effectiveBlocks: item.inspect_blocks?.length
      ? item.inspect_blocks
      : ["text"],
    failMode: item.fail_mode ?? ("close" as const),
    oversize: item.on_oversize || "reject",
    timeout: item.timeout_ms || rules.timeoutDefault,
    windowBytes: item.window_bytes || 512,
    wait: item.window_max_wait_ms || 250,
  };
}

export function credentialView(
  item: ExternalCallout,
  initial?: ExternalCallout,
) {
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

export function parseParams(text: string): {
  value?: Record<string, unknown>;
  error?: string;
} {
  if (!text.trim()) return {};
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value))
      return { error: "params" };
    if (bytes.encode(JSON.stringify(value)).length > 16384)
      return { error: "paramsSize" };
    return { value };
  } catch {
    return { error: "params" };
  }
}

export function calloutPayload({
  has_credential: _,
  credential,
  clear_credential,
  ...item
}: ExternalCallout) {
  return {
    ...item,
    fail_mode: item.fail_mode ?? "close",
    ...(credential
      ? { credential }
      : clear_credential
        ? { clear_credential: true }
        : {}),
  };
}

export function calloutErrors(
  stage: Stage,
  item: ExternalCallout,
  otherIds: string[],
) {
  const errors: Partial<Record<keyof ExternalCallout, string>> = {};
  const { id, url, credential, credential_header, inspect_blocks } = item;
  const view = calloutView(stage, item);
  const invalidId = idError(id, otherIds);
  if (invalidId) errors.id = invalidId;
  if (!validURL(url)) errors.url = "url";
  if (credential && (!credential.trim() || !validFieldValue(credential)))
    errors.credential = "credential";
  if (credential_header && !headerToken.test(credential_header))
    errors.credential_header = "credential_header";
  if (!view.inputs.some((v) => v === view.input)) errors.input = "input";
  if (!["open", "close"].includes(view.failMode)) errors.fail_mode = "option";
  if (!["reject", "truncate"].includes(view.oversize))
    errors.on_oversize = "option";
  const conflict = view.choices.find((c) => c.checked && c.restricted);
  if (conflict?.restricted) errors.allow_mutations = conflict.restricted;
  if (inspect_blocks?.some((b) => !view.output || !blocks.includes(b)))
    errors.inspect_blocks = "option";
  for (const [key, max] of Object.entries({
    ...limits,
    timeout_ms: view.timeoutMax,
  })) {
    const value = item[key as keyof typeof limits | "timeout_ms"] ?? 0;
    if (!Number.isInteger(value) || value < 0 || value > max)
      errors[key as keyof ExternalCallout] = "range";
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
