import { type DataProvider, Refine } from "@refinedev/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { emptyChain } from "@/domains/gateway-policy/lib/chain";
import type { BuiltinItem } from "@/domains/gateway-policy/types";
import { BuiltinPolicySheet } from "./BuiltinPolicySheet";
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
  expect(screen.queryByText("gateway_policies.position")).toBeNull();
  fireEvent.click(screen.getByText("gateway_policies.fields.keywords"));
  const first = screen.getByRole("textbox", {
    name: /gateway_policies.fields.keyword/,
  });
  fireEvent.paste(first, {
    clipboardData: { getData: () => "secret\nconfidential\n" },
  });
  fireEvent.keyDown(first, { key: "Enter" });
  const inserted = screen.getAllByRole("textbox", {
    name: /gateway_policies.fields.keyword/,
  })[1];
  fireEvent.change(inserted, { target: { value: "temporary" } });
  fireEvent.click(
    screen.getAllByRole("button", {
      name: /gateway_policies.removeKeyword/,
    })[1],
  );
  screen.getByText("2 / 32");
  screen.getByText("gateway_policies.streamingDeny");
  screen.getByText("gateway_policies.auditHint");
  fireEvent.click(screen.getByText("buttons.save"));

  await waitFor(() => expect(custom).toHaveBeenCalledTimes(1));
  expect(custom.mock.calls[0][0]).toMatchObject({
    payload: {
      chain: {
        request: [{ config: { keywords: ["secret", "confidential"] } }],
      },
    },
    method: "put",
    url: "/gateway_policies",
  });
});

it("edits linked output settings from either execution without cloning the policy", () => {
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

  expect(screen.getAllByText("safe")).toHaveLength(2);
  fireEvent.click(screen.getAllByText("safe")[1]);
  screen.getByDisplayValue("secret");
});

it("keeps positions per stage and saves only the final callout placement", async () => {
  const custom = vi.fn().mockResolvedValue({ data: {} });
  const existing = { id: "first", url: "https://first.example" };
  render(
    <Refine
      dataProvider={{
        default: { getApiUrl: () => "", custom } as unknown as DataProvider,
      }}
      options={{ disableTelemetry: true }}
    >
      <PolicyChainEditor
        title="Global"
        editable
        scope={{ scope_type: "global" }}
        chain={{
          ...emptyChain(),
          request: [existing],
          response_stream: [existing],
        }}
      />
    </Refine>,
  );
  fireEvent.click(
    screen.getAllByRole("button", { name: "gateway_policies.add" })[0],
  );
  fireEvent.click(
    screen.getByRole("button", { name: /gateway_policies.types.custom/ }),
  );
  fireEvent.change(screen.getByLabelText("gateway_policies.fields.id"), {
    target: { value: "second" },
  });
  fireEvent.change(screen.getByLabelText("gateway_policies.fields.url"), {
    target: { value: "https://second.example" },
  });
  const choose = (stage: string) =>
    fireEvent.click(
      screen.getByRole("radio", { name: `gateway_policies.stages.${stage}` }),
    );
  choose("response_stream");
  fireEvent.click(
    screen.getByRole("button", { name: "gateway_policies.moveBefore:first" }),
  );
  choose("request");
  screen.getByRole("button", { name: "gateway_policies.moveBefore:first" });
  choose("response_stream");
  fireEvent.click(screen.getByText("buttons.save"));
  await waitFor(() => expect(custom).toHaveBeenCalledTimes(1));
  expect(custom.mock.calls[0][0].payload.chain).toMatchObject({
    request: [existing],
    response_stream: [{ id: "second" }, existing],
  });
});

it("closes a changed built-in policy immediately", () => {
  const guard: BuiltinItem = {
    id: "safe",
    builtin: "content_guardrail",
    fail_mode: "close",
    config: { keywords: ["secret"], keyword_action: "deny" },
  };
  const other = { ...guard, id: "other" };
  const chain = {
    ...emptyChain(),
    response: [other, guard],
    response_stream: [other, guard],
  };
  const onApply = vi.fn();
  const onClose = vi.fn();
  render(
    <BuiltinPolicySheet
      scope={{ scope_type: "global" }}
      builtin="content_guardrail"
      initial={guard}
      chain={chain}
      onClose={onClose}
      onApply={onApply}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "gateway_policies.up:safe" }),
  );
  fireEvent.click(screen.getByText("buttons.cancel"));
  expect(onClose).toHaveBeenCalledOnce();
});

it("keeps the target locked until an order draft is resolved", () => {
  const lock = vi.fn();
  const request = ["a", "b"].map((id) => ({
    id,
    url: "https://service.example",
  }));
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
        chain={{ ...emptyChain(), request }}
        onOrdering={lock}
      />
    </Refine>,
  );

  fireEvent.click(
    screen.getAllByRole("button", { name: /gateway_policies.down/ })[0],
  );
  screen.getByText("gateway_policies.orderDraft");
  expect(lock).toHaveBeenLastCalledWith(true);
  fireEvent.click(
    screen.getByRole("button", { name: "gateway_policies.up:a" }),
  );
  expect(lock).toHaveBeenLastCalledWith(false);
});

it("inserts after the inherited prefix and writes only the local chain", async () => {
  const custom = vi.fn().mockResolvedValue({ data: {} });
  const first = { id: "audit", url: "https://audit.example" };
  render(
    <MemoryRouter>
      <Refine
        dataProvider={{
          default: { getApiUrl: () => "", custom } as unknown as DataProvider,
        }}
        options={{ disableTelemetry: true }}
      >
        <PolicyChainEditor
          title="Local"
          editable
          scope={{ scope_type: "workspace", workspace: "prod" }}
          chain={{ ...emptyChain(), request: [first] }}
          parents={[
            {
              scope: "global",
              chain: { ...emptyChain(), request: [{ ...first, id: "parent" }] },
            },
          ]}
        />
      </Refine>
    </MemoryRouter>,
  );
  screen.getByText("gateway_policies.scope.global");
  expect(screen.getAllByRole("button", { name: "buttons.edit" }).length).toBe(
    1,
  );
  fireEvent.click(
    screen.getAllByRole("button", { name: /gateway_policies.insertAt/ })[0],
  );
  fireEvent.click(
    screen.getByRole("button", { name: /gateway_policies.types.custom/ }),
  );
  fireEvent.change(screen.getByLabelText("gateway_policies.fields.id"), {
    target: { value: "local" },
  });
  fireEvent.change(screen.getByLabelText("gateway_policies.fields.url"), {
    target: { value: "https://example.com" },
  });
  fireEvent.click(screen.getByText("buttons.save"));
  await waitFor(() => expect(custom).toHaveBeenCalledOnce());
  expect(custom.mock.calls[0][0].payload.chain.request).toMatchObject([
    { id: "local" },
    first,
  ]);
});
