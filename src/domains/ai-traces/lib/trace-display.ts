import type { AITrace } from "@/foundation/ai-traces/ai-traces";
import { STATUS_TONE } from "@/foundation/role/status-tone";
import { formatTokens } from "@/foundation/role/unit";

export const STREAM_STATE_OPTIONS = [
  "completed",
  "downstream_interrupted",
  "upstream_incomplete",
  "gateway_failed",
  "incomplete_unknown",
] as const;

export type TraceBadgeDisplay = {
  label: string;
  description: string;
  toneClass: string;
};

type StreamStateDisplay = {
  raw: string;
  label: string;
  description: string | null;
  toneClass: string;
  isAbnormal: boolean;
};

const STREAM_STATE_TONES: Record<string, { tone: string; abnormal: boolean }> =
  {
    completed: { tone: STATUS_TONE.positive, abnormal: false },
    downstream_interrupted: { tone: STATUS_TONE.notice, abnormal: true },
    upstream_incomplete: { tone: STATUS_TONE.serious, abnormal: true },
    gateway_failed: { tone: STATUS_TONE.serious, abnormal: true },
    incomplete_unknown: { tone: STATUS_TONE.notice, abnormal: true },
  };

const usageBadge = (
  source: string,
  t: (key: string) => string,
): TraceBadgeDisplay => ({
  label: t(
    `ai_traces.usageBadge.${source === "gateway_estimate" ? "estimated" : source === "provider_partial" ? "partial" : source}`,
  ),
  description: t(`ai_traces.usageSourceDesc.${source}`),
  toneClass:
    source === "gateway_estimate" ? STATUS_TONE.neutral : STATUS_TONE.notice,
});

export function describeStreamState(
  streamState: string | undefined,
  t: (key: string) => string,
): StreamStateDisplay | null {
  if (!streamState) return null;
  const known = STREAM_STATE_TONES[streamState];
  return {
    raw: streamState,
    label: known ? t(`ai_traces.streamState.${streamState}`) : streamState,
    description: known ? t(`ai_traces.streamStateDesc.${streamState}`) : null,
    toneClass: known?.tone ?? STATUS_TONE.notice,
    isAbnormal: known?.abnormal ?? true,
  };
}

export function describeTraceTokenCell(
  trace: Pick<
    AITrace,
    | "usage_source"
    | "prompt_tokens"
    | "completion_tokens"
    | "total_tokens"
    | "estimated_total_tokens"
  >,
  t: (key: string) => string,
) {
  if (trace.usage_source === "unsettled") {
    return {
      text: null,
      showEmptyValue: false,
      badge: usageBadge("unsettled", t),
    };
  }
  if (trace.usage_source === "provider_partial") {
    const value =
      trace.prompt_tokens == null && trace.completion_tokens == null
        ? null
        : (trace.prompt_tokens ?? 0) + (trace.completion_tokens ?? 0);
    return {
      text: formatTokens(value),
      showEmptyValue: value == null,
      badge: usageBadge("provider_partial", t),
    };
  }
  if (trace.usage_source === "gateway_estimate") {
    const value = formatTokens(trace.estimated_total_tokens);
    return {
      text: value == null ? null : `~${value}`,
      showEmptyValue: value == null,
      badge: usageBadge("gateway_estimate", t),
    };
  }
  const text = formatTokens(trace.total_tokens);
  return { text, showEmptyValue: text == null, badge: null };
}

type TokenBreakdown = {
  prompt: string | null;
  completion: string | null;
  total: string | null;
};
const exact = (value?: number) =>
  value == null ? null : value.toLocaleString();
const estimated = (value?: number) =>
  value == null ? null : `~${value.toLocaleString()}`;

export function describeTraceTokenDetail(
  trace: Pick<
    AITrace,
    | "usage_source"
    | "prompt_tokens"
    | "completion_tokens"
    | "total_tokens"
    | "estimated_prompt_tokens"
    | "estimated_completion_tokens"
    | "estimated_total_tokens"
  >,
  t: (key: string) => string,
): {
  primary: TokenBreakdown | null;
  badge: TraceBadgeDisplay | null;
  note: string | null;
} {
  if (trace.usage_source === "unsettled") {
    return {
      primary: null,
      badge: usageBadge("unsettled", t),
      note: t("ai_traces.detail.unsettledNote"),
    };
  }
  if (trace.usage_source === "gateway_estimate") {
    return {
      primary: {
        prompt: estimated(trace.estimated_prompt_tokens),
        completion: estimated(trace.estimated_completion_tokens),
        total: estimated(trace.estimated_total_tokens),
      },
      badge: {
        ...usageBadge("gateway_estimate", t),
        label: t("ai_traces.usageBadge.estimatedFull"),
      },
      note: t("ai_traces.detail.gatewayEstimateNote"),
    };
  }
  return {
    primary: {
      prompt: exact(trace.prompt_tokens),
      completion: exact(trace.completion_tokens),
      total: exact(trace.total_tokens),
    },
    badge:
      trace.usage_source === "provider_partial"
        ? usageBadge("provider_partial", t)
        : null,
    note: null,
  };
}

export function formatTraceThroughput(
  trace: Pick<
    AITrace,
    "usage_source" | "stream_state" | "completion_tokens" | "duration_ms"
  >,
) {
  const final =
    trace.usage_source === "provider_final" ||
    (!trace.usage_source &&
      (!trace.stream_state || trace.stream_state === "completed"));
  if (
    !final ||
    trace.completion_tokens == null ||
    !trace.duration_ms ||
    trace.duration_ms <= 0
  )
    return null;
  return (trace.completion_tokens / (trace.duration_ms / 1000)).toFixed(1);
}

export function describeTraceMeta(
  trace: Pick<
    AITrace,
    | "stream_state"
    | "usage_source"
    | "termination_signal"
    | "finish_reason"
    | "message_id"
    | "provider_request_id"
  >,
  t: (key: string) => string,
) {
  return {
    streamStateLabel: describeStreamState(trace.stream_state, t)?.label ?? null,
    usageSourceLabel: trace.usage_source
      ? t(`ai_traces.usageSource.${trace.usage_source}`)
      : null,
    terminationSignal: trace.termination_signal || null,
    finishReason: trace.finish_reason || null,
    messageId: trace.message_id || null,
    providerRequestId: trace.provider_request_id || null,
  };
}
