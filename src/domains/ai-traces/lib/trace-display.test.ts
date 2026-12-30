import { describe, expect, it } from "vitest";
import { STATUS_TONE } from "@/foundation/role/status-tone";
import {
  describeStreamState,
  describeTraceMeta,
  describeTraceTokenCell,
  describeTraceTokenDetail,
  formatTraceThroughput,
} from "./trace-display";

const t = (key: string) => key;

describe("trace display helpers", () => {
  it.each([
    [undefined, null],
    [
      "completed",
      {
        raw: "completed",
        label: "ai_traces.streamState.completed",
        description: "ai_traces.streamStateDesc.completed",
        toneClass: STATUS_TONE.positive,
        isAbnormal: false,
      },
    ],
    [
      "downstream_interrupted",
      {
        raw: "downstream_interrupted",
        label: "ai_traces.streamState.downstream_interrupted",
        description: "ai_traces.streamStateDesc.downstream_interrupted",
        toneClass: STATUS_TONE.notice,
        isAbnormal: true,
      },
    ],
    [
      "future_state",
      {
        raw: "future_state",
        label: "future_state",
        description: null,
        toneClass: STATUS_TONE.notice,
        isAbnormal: true,
      },
    ],
  ])("maps stream state %s", (state, expected) =>
    expect(describeStreamState(state, t)).toEqual(expected),
  );

  it.each([
    [
      { usage_source: "provider_final", total_tokens: 2350 },
      "2.35K",
      null,
      false,
    ],
    [{ total_tokens: 800 }, "800", null, false],
    [
      { usage_source: "provider_partial", prompt_tokens: 5000 },
      "5K",
      "partial",
      false,
    ],
    [
      { usage_source: "gateway_estimate", estimated_total_tokens: 1250 },
      "~1.25K",
      "estimated",
      false,
    ],
    [{ usage_source: "unsettled" }, null, "unsettled", false],
    [{}, null, null, true],
  ])("formats token cell", (trace, text, badge, empty) => {
    const actual = describeTraceTokenCell(trace, t);
    expect(actual.text).toBe(text);
    expect(actual.showEmptyValue).toBe(empty);
    expect(actual.badge?.label).toBe(
      badge ? `ai_traces.usageBadge.${badge}` : undefined,
    );
  });

  it.each([
    [
      {
        usage_source: "provider_final",
        prompt_tokens: 100,
        completion_tokens: 250,
        total_tokens: 350,
      },
      ["100", "250", "350"],
      null,
    ],
    [
      { usage_source: "provider_partial", prompt_tokens: 5000 },
      ["5,000", null, null],
      "partial",
    ],
    [
      {
        usage_source: "gateway_estimate",
        estimated_completion_tokens: 400,
        estimated_total_tokens: 400,
      },
      [null, "~400", "~400"],
      "estimatedFull",
    ],
    [{ usage_source: "unsettled" }, null, "unsettled"],
  ])("formats token detail", (trace, primary, badge) => {
    const actual = describeTraceTokenDetail(trace, t);
    expect(
      actual.primary && [
        actual.primary.prompt,
        actual.primary.completion,
        actual.primary.total,
      ],
    ).toEqual(primary);
    expect(actual.badge?.label).toBe(
      badge ? `ai_traces.usageBadge.${badge}` : undefined,
    );
  });

  it.each([
    [
      {
        usage_source: "provider_final",
        completion_tokens: 1552,
        duration_ms: 10000,
      },
      "155.2",
    ],
    [{ completion_tokens: 500, duration_ms: 2500 }, "200.0"],
    [
      {
        stream_state: "downstream_interrupted",
        completion_tokens: 500,
        duration_ms: 2500,
      },
      null,
    ],
    [
      {
        usage_source: "provider_partial",
        completion_tokens: 120,
        duration_ms: 2000,
      },
      null,
    ],
    [
      {
        usage_source: "provider_final",
        completion_tokens: 100,
        duration_ms: 0,
      },
      null,
    ],
  ])("gates throughput", (trace, expected) =>
    expect(formatTraceThroughput(trace)).toBe(expected),
  );

  it("normalizes metadata", () => {
    expect(
      describeTraceMeta(
        {
          stream_state: "upstream_incomplete",
          usage_source: "provider_partial",
          termination_signal: "upstream_eof",
          finish_reason: "error",
          message_id: "msg_01",
          provider_request_id: "req_01",
        },
        t,
      ),
    ).toEqual({
      streamStateLabel: "ai_traces.streamState.upstream_incomplete",
      usageSourceLabel: "ai_traces.usageSource.provider_partial",
      terminationSignal: "upstream_eof",
      finishReason: "error",
      messageId: "msg_01",
      providerRequestId: "req_01",
    });
  });
});
