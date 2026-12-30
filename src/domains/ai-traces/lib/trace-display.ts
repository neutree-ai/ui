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

type Translator = (key: string) => string;
type TokenTrace = Pick<
	AITrace,
	| "usage_source"
	| "prompt_tokens"
	| "completion_tokens"
	| "total_tokens"
	| "estimated_prompt_tokens"
	| "estimated_completion_tokens"
	| "estimated_total_tokens"
>;
type TokenBreakdown = { prompt: string | null; completion: string | null; total: string | null };

const STREAM_STATE_TONES: Record<string, [string, boolean]> = {
	completed: [STATUS_TONE.positive, false],
	downstream_interrupted: [STATUS_TONE.notice, true],
	upstream_incomplete: [STATUS_TONE.serious, true],
	gateway_failed: [STATUS_TONE.serious, true],
	incomplete_unknown: [STATUS_TONE.notice, true],
};
const USAGE_LABELS: Record<string, string> = { provider_partial: "partial", gateway_estimate: "estimated" };
const exact = (value?: number) => (value == null ? null : value.toLocaleString());
const estimated = (value?: number) => (value == null ? null : `~${value.toLocaleString()}`);
const usageBadge = (source: string, t: Translator): TraceBadgeDisplay => ({
	label: t(`ai_traces.usageBadge.${USAGE_LABELS[source] ?? source}`),
	description: t(`ai_traces.usageSourceDesc.${source}`),
	toneClass: source === "gateway_estimate" ? STATUS_TONE.neutral : STATUS_TONE.notice,
});

export function describeStreamState(streamState: string | undefined, t: Translator) {
	if (!streamState) return null;
	const known = STREAM_STATE_TONES[streamState];
	return {
		raw: streamState,
		label: known ? t(`ai_traces.streamState.${streamState}`) : streamState,
		description: known ? t(`ai_traces.streamStateDesc.${streamState}`) : null,
		toneClass: known?.[0] ?? STATUS_TONE.notice,
		isAbnormal: known?.[1] ?? true,
	};
}

export function describeTraceTokenCell(trace: TokenTrace, t: Translator) {
	const source = trace.usage_source;
	if (source === "unsettled") return { text: null, showEmptyValue: false, badge: usageBadge(source, t) };
	if (source === "provider_partial") {
		const value = trace.prompt_tokens == null && trace.completion_tokens == null ? null : (trace.prompt_tokens ?? 0) + (trace.completion_tokens ?? 0);
		return { text: formatTokens(value), showEmptyValue: value == null, badge: usageBadge(source, t) };
	}
	if (source === "gateway_estimate") {
		const value = formatTokens(trace.estimated_total_tokens);
		return { text: value == null ? null : `~${value}`, showEmptyValue: value == null, badge: usageBadge(source, t) };
	}
	const text = formatTokens(trace.total_tokens);
	return { text, showEmptyValue: text == null, badge: null };
}

export function describeTraceTokenDetail(trace: TokenTrace, t: Translator): {
	primary: TokenBreakdown | null;
	badge: TraceBadgeDisplay | null;
	note: string | null;
} {
	const source = trace.usage_source;
	if (source === "unsettled") return { primary: null, badge: usageBadge(source, t), note: t("ai_traces.detail.unsettledNote") };
	if (source === "gateway_estimate") {
		return {
			primary: { prompt: estimated(trace.estimated_prompt_tokens), completion: estimated(trace.estimated_completion_tokens), total: estimated(trace.estimated_total_tokens) },
			badge: { ...usageBadge(source, t), label: t("ai_traces.usageBadge.estimatedFull") },
			note: t("ai_traces.detail.gatewayEstimateNote"),
		};
	}
	return {
		primary: { prompt: exact(trace.prompt_tokens), completion: exact(trace.completion_tokens), total: exact(trace.total_tokens) },
		badge: source === "provider_partial" ? usageBadge(source, t) : null,
		note: null,
	};
}

export function formatTraceThroughput(trace: Pick<AITrace, "usage_source" | "stream_state" | "completion_tokens" | "duration_ms">) {
	const trusted = trace.usage_source === "provider_final" || (!trace.usage_source && (!trace.stream_state || trace.stream_state === "completed"));
	if (!trusted || trace.completion_tokens == null || !trace.duration_ms || trace.duration_ms <= 0) return null;
	return (trace.completion_tokens / (trace.duration_ms / 1000)).toFixed(1);
}

export function describeTraceMeta(
	trace: Pick<AITrace, "stream_state" | "usage_source" | "termination_signal" | "finish_reason" | "message_id" | "provider_request_id">,
	t: Translator,
) {
	return {
		streamStateLabel: describeStreamState(trace.stream_state, t)?.label ?? null,
		usageSourceLabel: trace.usage_source ? t(`ai_traces.usageSource.${trace.usage_source}`) : null,
		terminationSignal: trace.termination_signal || null,
		finishReason: trace.finish_reason || null,
		messageId: trace.message_id || null,
		providerRequestId: trace.provider_request_id || null,
	};
}
