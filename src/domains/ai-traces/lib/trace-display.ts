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

export function describeStreamState(
  streamState: string | undefined,
  t: (key: string) => string,
): StreamStateDisplay | null {
  if (!streamState) return null;
  switch (streamState) {
    case "completed":
      return {
        raw: streamState,
        label: t("ai_traces.streamState.completed"),
        description: t("ai_traces.streamStateDesc.completed"),
        toneClass: STATUS_TONE.positive,
        isAbnormal: false,
      };
    case "downstream_interrupted":
      return {
        raw: streamState,
        label: t("ai_traces.streamState.downstream_interrupted"),
        description: t("ai_traces.streamStateDesc.downstream_interrupted"),
        toneClass: STATUS_TONE.notice,
        isAbnormal: true,
      };
    case "upstream_incomplete":
      return {
        raw: streamState,
        label: t("ai_traces.streamState.upstream_incomplete"),
        description: t("ai_traces.streamStateDesc.upstream_incomplete"),
        toneClass: STATUS_TONE.serious,
        isAbnormal: true,
      };
    case "gateway_failed":
      return {
        raw: streamState,
        label: t("ai_traces.streamState.gateway_failed"),
        description: t("ai_traces.streamStateDesc.gateway_failed"),
        toneClass: STATUS_TONE.serious,
        isAbnormal: true,
      };
    case "incomplete_unknown":
      return {
        raw: streamState,
        label: t("ai_traces.streamState.incomplete_unknown"),
        description: t("ai_traces.streamStateDesc.incomplete_unknown"),
        toneClass: STATUS_TONE.notice,
        isAbnormal: true,
      };
    default:
      return {
        raw: streamState,
        label: streamState,
        description: null,
        toneClass: STATUS_TONE.notice,
        isAbnormal: true,
      };
  }
}

function formatUsageSourceLabel(
  usageSource: string | undefined,
  t: (key: string) => string,
): string | null {
  if (!usageSource) return null;
  switch (usageSource) {
    case "provider_final":
      return t("ai_traces.usageSource.provider_final");
    case "provider_partial":
      return t("ai_traces.usageSource.provider_partial");
    case "gateway_estimate":
      return t("ai_traces.usageSource.gateway_estimate");
    case "unsettled":
      return t("ai_traces.usageSource.unsettled");
    default:
      return usageSource;
  }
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
): {
  text: string | null;
  showEmptyValue: boolean;
  badge: TraceBadgeDisplay | null;
} {
  switch (trace.usage_source) {
    case "provider_partial": {
      const hasKnownPart =
        trace.prompt_tokens != null || trace.completion_tokens != null;
      const sum = hasKnownPart
        ? (trace.prompt_tokens ?? 0) + (trace.completion_tokens ?? 0)
        : null;
      const text = formatTokens(sum);
      return {
        text,
        showEmptyValue: text === null,
        badge: {
          label: t("ai_traces.usageBadge.partial"),
          description: t("ai_traces.usageSourceDesc.provider_partial"),
          toneClass: STATUS_TONE.notice,
        },
      };
    }
    case "gateway_estimate": {
      const formatted = formatTokens(trace.estimated_total_tokens);
      const text = formatted !== null ? `~${formatted}` : null;
      return {
        text,
        showEmptyValue: text === null,
        badge: {
          label: t("ai_traces.usageBadge.estimated"),
          description: t("ai_traces.usageSourceDesc.gateway_estimate"),
          toneClass: STATUS_TONE.neutral,
        },
      };
    }
    case "unsettled":
      return {
        text: null,
        showEmptyValue: false,
        badge: {
          label: t("ai_traces.usageBadge.unsettled"),
          description: t("ai_traces.usageSourceDesc.unsettled"),
          toneClass: STATUS_TONE.notice,
        },
      };
    default: {
      const text = formatTokens(trace.total_tokens);
      return {
        text,
        showEmptyValue: text === null,
        badge: null,
      };
    }
  }
}

type TokenBreakdown = {
  prompt: string | null;
  completion: string | null;
  total: string | null;
};

function formatExactCount(value?: number): string | null {
  return value == null ? null : value.toLocaleString();
}

function formatEstimatedCount(value?: number): string | null {
  return value == null ? null : `~${value.toLocaleString()}`;
}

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
  opsEstimate: (TokenBreakdown & { label: string }) | null;
  note: string | null;
} {
  switch (trace.usage_source) {
    case "unsettled":
      return {
        primary: null,
        badge: {
          label: t("ai_traces.usageBadge.unsettled"),
          description: t("ai_traces.usageSourceDesc.unsettled"),
          toneClass: STATUS_TONE.notice,
        },
        opsEstimate: null,
        note: t("ai_traces.detail.unsettledNote"),
      };
    case "gateway_estimate":
      return {
        primary: {
          prompt: formatEstimatedCount(trace.estimated_prompt_tokens),
          completion: formatEstimatedCount(trace.estimated_completion_tokens),
          total: formatEstimatedCount(trace.estimated_total_tokens),
        },
        badge: {
          label: t("ai_traces.usageBadge.estimatedFull"),
          description: t("ai_traces.usageSourceDesc.gateway_estimate"),
          toneClass: STATUS_TONE.neutral,
        },
        opsEstimate: null,
        note: t("ai_traces.detail.gatewayEstimateNote"),
      };
    case "provider_partial": {
      const hasEstimate =
        trace.estimated_prompt_tokens != null ||
        trace.estimated_completion_tokens != null ||
        trace.estimated_total_tokens != null;
      return {
        primary: {
          prompt: formatExactCount(trace.prompt_tokens),
          completion: formatExactCount(trace.completion_tokens),
          total: formatExactCount(trace.total_tokens),
        },
        badge: {
          label: t("ai_traces.usageBadge.partial"),
          description: t("ai_traces.usageSourceDesc.provider_partial"),
          toneClass: STATUS_TONE.notice,
        },
        opsEstimate: hasEstimate
          ? {
              label: t("ai_traces.detail.opsEstimateLabel"),
              prompt: formatEstimatedCount(trace.estimated_prompt_tokens),
              completion: formatEstimatedCount(
                trace.estimated_completion_tokens,
              ),
              total: formatEstimatedCount(trace.estimated_total_tokens),
            }
          : null,
        note: null,
      };
    }
    default:
      return {
        primary: {
          prompt: formatExactCount(trace.prompt_tokens),
          completion: formatExactCount(trace.completion_tokens),
          total: formatExactCount(trace.total_tokens),
        },
        badge: null,
        opsEstimate: null,
        note: null,
      };
  }
}

export function formatTraceThroughput(
  trace: Pick<
    AITrace,
    "usage_source" | "stream_state" | "completion_tokens" | "duration_ms"
  >,
): string | null {
  const isFinalUsage =
    trace.usage_source === "provider_final" ||
    (!trace.usage_source &&
      (!trace.stream_state || trace.stream_state === "completed"));
  if (
    !isFinalUsage ||
    trace.completion_tokens == null ||
    !trace.duration_ms ||
    trace.duration_ms <= 0
  ) {
    return null;
  }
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
    usageSourceLabel: formatUsageSourceLabel(trace.usage_source, t),
    terminationSignal: trace.termination_signal || null,
    finishReason: trace.finish_reason || null,
    messageId: trace.message_id || null,
    providerRequestId: trace.provider_request_id || null,
  };
}
