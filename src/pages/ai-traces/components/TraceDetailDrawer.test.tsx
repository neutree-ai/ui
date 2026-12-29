import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({
    data: {
      request_body: JSON.stringify({
        messages: [{ role: "user", content: "hello" }],
      }),
      response_body: "{}",
    },
    isLoading: false,
    error: null,
  }),
}));

vi.mock("@refinedev/core", () => ({
  useList: () => ({ data: { data: [] } }),
  useShowButton: () => ({ label: "Show" }),
  useNavigation: () => ({
    list: vi.fn(),
    show: vi.fn(),
    create: vi.fn(),
    edit: vi.fn(),
    goBack: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
  }),
  useGo: () => vi.fn(),
}));

vi.mock("@/foundation/ai-traces/ai-traces", () => ({
  fetchAITrace: vi.fn(),
}));

vi.mock("@/foundation/api-key-reference/ApiKeyLabel", () => ({
  ApiKeyLabel: () => <span>api-key</span>,
}));

vi.mock("@/foundation/role/Timestamp", () => ({
  default: () => <span>timestamp</span>,
}));

vi.mock("@/foundation/scene/ShowButton", () => ({
  ShowButton: () => <button type="button">show</button>,
}));

import { TraceDetailDrawer } from "./TraceDetailDrawer";

const trace = {
  request_id: "req-1",
  time: "2026-09-18T08:00:00Z",
  workspace: "default",
  endpoint_type: "external",
  endpoint_name: "endpoint-1",
  response_status: 200,
};

describe("TraceDetailDrawer", () => {
  it("offers the formatted/raw switch for a request body it can format", () => {
    render(
      <TooltipProvider>
        <TraceDetailDrawer trace={trace} open onOpenChange={vi.fn()} />
      </TooltipProvider>,
    );

    screen.getByRole("button", { name: "ai_traces.detail.viewFormatted" });
    screen.getByRole("button", { name: "ai_traces.detail.viewRaw" });
  });

  it("shows the final destination separately from the request and response models", () => {
    render(
      <TooltipProvider>
        <TraceDetailDrawer
          trace={{
            ...trace,
            request_model: "public-model",
            response_model: "response-model",
            upstream: "provider",
            upstream_model: "mapped-model",
          }}
          open
          onOpenChange={vi.fn()}
        />
      </TooltipProvider>,
    );
    for (const value of [
      "public-model",
      "response-model",
      "provider",
      "mapped-model",
    ]) {
      screen.getByText(value);
    }
    expect(screen.queryByText("ai_traces.routing.reason")).toBeNull();
    expect(screen.queryByText("ai_traces.detail.messageId")).toBeNull();
    expect(screen.queryByText("ai_traces.detail.providerRequestId")).toBeNull();
  });

  it("renders interrupted stream metadata, partial usage with separate ops estimate, and copyable correlation IDs", () => {
    render(
      <TooltipProvider>
        <TraceDetailDrawer
          trace={{
            ...trace,
            stream: true,
            stream_state: "upstream_incomplete",
            termination_signal: "upstream_eof",
            finish_reason: "error",
            usage_source: "provider_partial",
            prompt_tokens: 5000,
            estimated_completion_tokens: 120,
            estimated_total_tokens: 5120,
            message_id: "msg_01XYZ",
            provider_request_id: "req_prov_42",
          }}
          open
          onOpenChange={vi.fn()}
        />
      </TooltipProvider>,
    );

    expect(
      screen.getAllByText("ai_traces.streamState.upstream_incomplete"),
    ).toHaveLength(2);
    screen.getByText("upstream_eof");
    screen.getByText("error");
    screen.getByText("ai_traces.usageSource.provider_partial");
    screen.getByText("ai_traces.usageBadge.partial");
    screen.getByText((5000).toLocaleString());
    screen.getByText(`~${(120).toLocaleString()}`);
    screen.getByText(`~${(5120).toLocaleString()}`);
    screen.getByText("msg_01XYZ");
    screen.getByText("req_prov_42");
    screen.getByRole("button", { name: "msg_01XYZ ai_traces.detail.copy" });
    screen.getByRole("button", { name: "req_prov_42 ai_traces.detail.copy" });
  });
});
