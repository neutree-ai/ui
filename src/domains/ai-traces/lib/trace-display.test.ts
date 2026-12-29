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

describe("describeStreamState", () => {
  it.each([
    { input: undefined, expected: null },
    { input: "", expected: null },
    {
      input: "completed",
      expected: {
        raw: "completed",
        label: "ai_traces.streamState.completed",
        description: "ai_traces.streamStateDesc.completed",
        toneClass: STATUS_TONE.positive,
        isAbnormal: false,
      },
    },
    {
      input: "downstream_interrupted",
      expected: {
        raw: "downstream_interrupted",
        label: "ai_traces.streamState.downstream_interrupted",
        description: "ai_traces.streamStateDesc.downstream_interrupted",
        toneClass: STATUS_TONE.notice,
        isAbnormal: true,
      },
    },
    {
      input: "upstream_incomplete",
      expected: {
        raw: "upstream_incomplete",
        label: "ai_traces.streamState.upstream_incomplete",
        description: "ai_traces.streamStateDesc.upstream_incomplete",
        toneClass: STATUS_TONE.serious,
        isAbnormal: true,
      },
    },
    {
      input: "gateway_failed",
      expected: {
        raw: "gateway_failed",
        label: "ai_traces.streamState.gateway_failed",
        description: "ai_traces.streamStateDesc.gateway_failed",
        toneClass: STATUS_TONE.serious,
        isAbnormal: true,
      },
    },
    {
      input: "incomplete_unknown",
      expected: {
        raw: "incomplete_unknown",
        label: "ai_traces.streamState.incomplete_unknown",
        description: "ai_traces.streamStateDesc.incomplete_unknown",
        toneClass: STATUS_TONE.notice,
        isAbnormal: true,
      },
    },
    {
      input: "future_custom_state",
      expected: {
        raw: "future_custom_state",
        label: "future_custom_state",
        description: null,
        toneClass: STATUS_TONE.notice,
        isAbnormal: true,
      },
    },
  ])("maps stream_state=$input", ({ input, expected }) => {
    expect(describeStreamState(input, t)).toEqual(expected);
  });
});

describe("describeTraceTokenCell", () => {
  it.each([
    {
      name: "provider_final exact total",
      trace: { usage_source: "provider_final", total_tokens: 2350 },
      expected: { text: "2.35K", showEmptyValue: false, badge: null },
    },
    {
      name: "legacy row without usage_source",
      trace: { total_tokens: 800 },
      expected: { text: "800", showEmptyValue: false, badge: null },
    },
    {
      name: "rejected 4xx without usage_source or tokens",
      trace: {},
      expected: { text: null, showEmptyValue: true, badge: null },
    },
    {
      name: "provider_partial sums known exact parts and ignores estimates",
      trace: {
        usage_source: "provider_partial",
        prompt_tokens: 5000,
        estimated_completion_tokens: 300,
        estimated_total_tokens: 5300,
      },
      expected: {
        text: "5K",
        showEmptyValue: false,
        badge: {
          label: "ai_traces.usageBadge.partial",
          description: "ai_traces.usageSourceDesc.provider_partial",
          toneClass: STATUS_TONE.notice,
        },
      },
    },
    {
      name: "provider_partial with both prompt and completion known",
      trace: {
        usage_source: "provider_partial",
        prompt_tokens: 120,
        completion_tokens: 80,
      },
      expected: {
        text: "200",
        showEmptyValue: false,
        badge: {
          label: "ai_traces.usageBadge.partial",
          description: "ai_traces.usageSourceDesc.provider_partial",
          toneClass: STATUS_TONE.notice,
        },
      },
    },
    {
      name: "provider_partial with zero known tokens renders EmptyValue + Partial",
      trace: { usage_source: "provider_partial" },
      expected: {
        text: null,
        showEmptyValue: true,
        badge: {
          label: "ai_traces.usageBadge.partial",
          description: "ai_traces.usageSourceDesc.provider_partial",
          toneClass: STATUS_TONE.notice,
        },
      },
    },
    {
      name: "gateway_estimate formats estimated_total_tokens with ~ and Est. badge",
      trace: {
        usage_source: "gateway_estimate",
        estimated_total_tokens: 1250,
      },
      expected: {
        text: "~1.25K",
        showEmptyValue: false,
        badge: {
          label: "ai_traces.usageBadge.estimated",
          description: "ai_traces.usageSourceDesc.gateway_estimate",
          toneClass: STATUS_TONE.neutral,
        },
      },
    },
    {
      name: "unsettled renders Unsettled badge without EmptyValue dash",
      trace: { usage_source: "unsettled" },
      expected: {
        text: null,
        showEmptyValue: false,
        badge: {
          label: "ai_traces.usageBadge.unsettled",
          description: "ai_traces.usageSourceDesc.unsettled",
          toneClass: STATUS_TONE.notice,
        },
      },
    },
  ])("$name", ({ trace, expected }) => {
    expect(describeTraceTokenCell(trace, t)).toEqual(expected);
  });
});

describe("describeTraceTokenDetail", () => {
  it.each([
    {
      name: "provider_final formats exact breakdown",
      trace: {
        usage_source: "provider_final",
        prompt_tokens: 100,
        completion_tokens: 250,
        total_tokens: 350,
      },
      expected: {
        primary: {
          prompt: (100).toLocaleString(),
          completion: (250).toLocaleString(),
          total: (350).toLocaleString(),
        },
        badge: null,
        opsEstimate: null,
        note: null,
      },
    },
    {
      name: "provider_partial keeps unknown exact fields null and separates ops estimate",
      trace: {
        usage_source: "provider_partial",
        prompt_tokens: 5000,
        estimated_completion_tokens: 120,
        estimated_total_tokens: 5120,
      },
      expected: {
        primary: {
          prompt: (5000).toLocaleString(),
          completion: null,
          total: null,
        },
        badge: {
          label: "ai_traces.usageBadge.partial",
          description: "ai_traces.usageSourceDesc.provider_partial",
          toneClass: STATUS_TONE.notice,
        },
        opsEstimate: {
          label: "ai_traces.detail.opsEstimateLabel",
          prompt: null,
          completion: `~${(120).toLocaleString()}`,
          total: `~${(5120).toLocaleString()}`,
        },
        note: null,
      },
    },
    {
      name: "gateway_estimate formats ~ breakdown and non-billed note",
      trace: {
        usage_source: "gateway_estimate",
        estimated_completion_tokens: 400,
        estimated_total_tokens: 400,
      },
      expected: {
        primary: {
          prompt: null,
          completion: `~${(400).toLocaleString()}`,
          total: `~${(400).toLocaleString()}`,
        },
        badge: {
          label: "ai_traces.usageBadge.estimatedFull",
          description: "ai_traces.usageSourceDesc.gateway_estimate",
          toneClass: STATUS_TONE.neutral,
        },
        opsEstimate: null,
        note: "ai_traces.detail.gatewayEstimateNote",
      },
    },
    {
      name: "unsettled omits fake zero breakdown and shows settlement note",
      trace: { usage_source: "unsettled" },
      expected: {
        primary: null,
        badge: {
          label: "ai_traces.usageBadge.unsettled",
          description: "ai_traces.usageSourceDesc.unsettled",
          toneClass: STATUS_TONE.notice,
        },
        opsEstimate: null,
        note: "ai_traces.detail.unsettledNote",
      },
    },
  ])("$name", ({ trace, expected }) => {
    expect(describeTraceTokenDetail(trace, t)).toEqual(expected);
  });
});

describe("formatTraceThroughput", () => {
  it.each([
    {
      name: "provider_final computes tok/s",
      trace: {
        usage_source: "provider_final",
        stream_state: "completed",
        completion_tokens: 1552,
        duration_ms: 10_000,
      },
      expected: "155.2",
    },
    {
      name: "zero completion tokens with positive duration formats 0.0",
      trace: {
        usage_source: "provider_final",
        completion_tokens: 0,
        duration_ms: 2000,
      },
      expected: "0.0",
    },
    {
      name: "brownfield row without usage_source or stream_state computes tok/s",
      trace: { completion_tokens: 500, duration_ms: 2500 },
      expected: "200.0",
    },
    {
      name: "brownfield row without usage_source and completed stream_state computes tok/s",
      trace: {
        stream_state: "completed",
        completion_tokens: 500,
        duration_ms: 2500,
      },
      expected: "200.0",
    },
    {
      name: "interrupted stream without usage_source suppresses tok/s",
      trace: {
        stream_state: "downstream_interrupted",
        completion_tokens: 500,
        duration_ms: 2500,
      },
      expected: null,
    },
    {
      name: "provider_partial suppresses tok/s",
      trace: {
        usage_source: "provider_partial",
        completion_tokens: 120,
        duration_ms: 2000,
      },
      expected: null,
    },
    {
      name: "gateway_estimate suppresses tok/s",
      trace: {
        usage_source: "gateway_estimate",
        duration_ms: 2000,
      },
      expected: null,
    },
    {
      name: "unsettled suppresses tok/s",
      trace: {
        usage_source: "unsettled",
        duration_ms: 2000,
      },
      expected: null,
    },
    {
      name: "zero or missing duration returns null",
      trace: {
        usage_source: "provider_final",
        completion_tokens: 100,
        duration_ms: 0,
      },
      expected: null,
    },
  ])("$name", ({ trace, expected }) => {
    expect(formatTraceThroughput(trace)).toBe(expected);
  });
});

describe("describeTraceMeta", () => {
  it("normalizes populated and missing metadata fields", () => {
    expect(
      describeTraceMeta(
        {
          stream_state: "upstream_incomplete",
          usage_source: "provider_partial",
          termination_signal: "upstream_eof",
          finish_reason: "error",
          message_id: "msg_01ABC",
          provider_request_id: "req_upstream_9",
        },
        t,
      ),
    ).toEqual({
      streamStateLabel: "ai_traces.streamState.upstream_incomplete",
      usageSourceLabel: "ai_traces.usageSource.provider_partial",
      terminationSignal: "upstream_eof",
      finishReason: "error",
      messageId: "msg_01ABC",
      providerRequestId: "req_upstream_9",
    });

    expect(describeTraceMeta({}, t)).toEqual({
      streamStateLabel: null,
      usageSourceLabel: null,
      terminationSignal: null,
      finishReason: null,
      messageId: null,
      providerRequestId: null,
    });
  });
});
