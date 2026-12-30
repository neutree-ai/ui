import { describe, expect, it } from "vitest";
import type { AITrace } from "@/foundation/ai-traces/ai-traces";
import { STATUS_TONE } from "@/foundation/role/status-tone";
import {
  describeStreamState,
  describeTraceMeta,
  describeTraceTokenCell,
  describeTraceTokenDetail,
  formatTraceThroughput,
} from "./trace-display";

const t = (key: string) => key;
const trace = (value: Record<string, unknown>) => value as AITrace;
const badgeKey = (value?: { label?: string } | null) =>
  value?.label?.split(".").pop();

describe("trace display helpers", () => {
  it.each([
    [undefined, null],
    ["completed", ["completed", STATUS_TONE.positive, false]],
    [
      "downstream_interrupted",
      ["downstream_interrupted", STATUS_TONE.notice, true],
    ],
    ["future_state", ["future_state", STATUS_TONE.notice, true]],
  ])("maps stream state %s", (state, expected) => {
    const actual = describeStreamState(state, t);
    expect(
      actual && [
        actual.label.split(".").pop(),
        actual.toneClass,
        actual.isAbnormal,
      ],
    ).toEqual(expected);
  });

  it.each([
    [
      trace({ usage_source: "provider_final", total_tokens: 2350 }),
      ["2.35K", undefined, false],
    ],
    [
      trace({ usage_source: "provider_partial", prompt_tokens: 5000 }),
      ["5K", "partial", false],
    ],
    [
      trace({ usage_source: "gateway_estimate", estimated_total_tokens: 1250 }),
      ["~1.25K", "estimated", false],
    ],
    [trace({ usage_source: "unsettled" }), [null, "unsettled", false]],
    [trace({}), [null, undefined, true]],
  ])("formats token cell", (input, expected) => {
    const actual = describeTraceTokenCell(input, t);
    expect([
      actual.text,
      badgeKey(actual.badge),
      actual.showEmptyValue,
    ]).toEqual(expected);
  });

  it.each([
    [
      trace({
        usage_source: "provider_final",
        prompt_tokens: 100,
        completion_tokens: 250,
        total_tokens: 350,
      }),
      ["100", "250", "350", undefined],
    ],
    [
      trace({ usage_source: "provider_partial", prompt_tokens: 5000 }),
      ["5,000", null, null, "partial"],
    ],
    [
      trace({
        usage_source: "gateway_estimate",
        estimated_completion_tokens: 400,
        estimated_total_tokens: 400,
      }),
      [null, "~400", "~400", "estimatedFull"],
    ],
  ])("formats token detail", (input, expected) => {
    const actual = describeTraceTokenDetail(input, t);
    expect(
      actual.primary && [
        actual.primary.prompt,
        actual.primary.completion,
        actual.primary.total,
        badgeKey(actual.badge),
      ],
    ).toEqual(expected);
  });
  it("marks unsettled detail", () => {
    const actual = describeTraceTokenDetail(
      trace({ usage_source: "unsettled" }),
      t,
    );
    expect([actual.primary, badgeKey(actual.badge)]).toEqual([
      null,
      "unsettled",
    ]);
  });

  it.each([
    [
      trace({
        usage_source: "provider_final",
        completion_tokens: 1552,
        duration_ms: 10000,
      }),
      "155.2",
    ],
    [trace({ completion_tokens: 500, duration_ms: 2500 }), "200.0"],
    [
      trace({
        stream_state: "downstream_interrupted",
        completion_tokens: 500,
        duration_ms: 2500,
      }),
      null,
    ],
    [
      trace({
        usage_source: "provider_partial",
        completion_tokens: 120,
        duration_ms: 2000,
      }),
      null,
    ],
  ])("gates throughput", (input, expected) =>
    expect(formatTraceThroughput(input)).toBe(expected),
  );

  it("normalizes metadata", () => {
    expect(
      describeTraceMeta(
        trace({
          stream_state: "upstream_incomplete",
          usage_source: "provider_partial",
          termination_signal: "upstream_eof",
          finish_reason: "error",
          message_id: "msg_01",
          provider_request_id: "req_01",
        }),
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
