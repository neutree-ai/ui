import { type DataProvider, Refine } from "@refinedev/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { emptyChain } from "@/domains/gateway-policy/lib/chain";
import type { BuiltinItem } from "@/domains/gateway-policy/types";
import { PolicyChainEditor } from "./PolicyChainEditor";

it("creates a guardrail from the empty-state card with prefilled id and saves immediately", async () => {
  const custom = vi.fn().mockResolvedValue({ data: {} });
  render(
    <Refine
      dataProvider={{
        default: {
          getApiUrl: () => "",
          custom,
        } as unknown as DataProvider,
      }}
      options={{ disableTelemetry: true }}
    >
      <PolicyChainEditor
        title="Global"
        editable
        scope={{ scope_type: "global" }}
        chain={emptyChain()}
      />
    </Refine>,
  );

  fireEvent.click(screen.getByText("gateway_policies.types.content_guardrail"));
  expect(
    (screen.getByLabelText("gateway_policies.fields.id") as HTMLInputElement)
      .value,
  ).toBe("content-guardrail-1");
  fireEvent.click(screen.getByText("gateway_policies.options.both"));
  fireEvent.click(screen.getByText("gateway_policies.fields.keywords"));
  fireEvent.change(screen.getByLabelText("gateway_policies.fields.keyword"), {
    target: { value: "secret\nconfidential\n" },
  });
  screen.getByText("2 / 32");
  screen.getByText("gateway_policies.streamingDeny");
  screen.getByText("gateway_policies.auditHint");
  fireEvent.click(screen.getByText("buttons.save"));

  await waitFor(() => expect(custom).toHaveBeenCalledTimes(1));
  expect(custom.mock.calls[0][0]).toMatchObject({
    method: "put",
    url: "/gateway_policies",
  });
});

it("renders multi-stage guardrail as one card in Policies view and links stages in Pipeline view", () => {
  const guard: BuiltinItem = {
    id: "safe",
    builtin: "content_guardrail",
    fail_mode: "close",
    config: { keywords: ["secret"], keyword_action: "deny" },
  };
  const chain = {
    ...emptyChain(),
    request: [guard],
    response: [guard],
    response_stream: [guard],
  };

  render(
    <Refine
      dataProvider={{
        default: { getApiUrl: () => "" } as unknown as DataProvider,
      }}
      options={{ disableTelemetry: true }}
    >
      <PolicyChainEditor
        title="Global"
        editable
        scope={{ scope_type: "global" }}
        chain={chain}
      />
    </Refine>,
  );

  expect(screen.getAllByText("safe")).toHaveLength(1);
  screen.getByText("gateway_policies.options.both");
  fireEvent.click(screen.getByText("gateway_policies.views.pipeline"));
  const links = screen.getAllByText(/^gateway_policies\.linked:/);
  expect(links).toHaveLength(2);
  fireEvent.click(links[1]);
  screen.getByDisplayValue("secret");
});
