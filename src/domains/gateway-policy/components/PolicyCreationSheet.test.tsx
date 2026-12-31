import { type DataProvider, Refine } from "@refinedev/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { emptyChain } from "@/domains/gateway-policy/lib/chain";
import { PolicyCreationSheet } from "./PolicyCreationSheet";

function provider(custom = vi.fn()) {
  return {
    getApiUrl: () => "",
    getList: async ({ resource }: { resource: string }) => ({
      data: resource === "endpoints" ? [{ metadata: { name: "chat" } }] : [],
      total: resource === "endpoints" ? 1 : 0,
    }),
    custom,
  } as unknown as DataProvider;
}

it("requires an explicit scope and a concrete endpoint before saving a callout", async () => {
  const custom = vi.fn().mockResolvedValue({ data: {} });
  const onSaved = vi.fn();
  render(
    <Refine
      dataProvider={{ default: provider(custom) }}
      options={{ disableTelemetry: true }}
    >
      <PolicyCreationSheet
        workspace="prod"
        rows={[]}
        onClose={vi.fn()}
        onSaved={onSaved}
      />
    </Refine>,
  );

  const callout = screen.getByRole<HTMLButtonElement>("button", {
    name: /gateway_policies.types.custom/,
  });
  expect(callout.disabled).toBe(true);
  screen.getByRole("radio", {
    name: "gateway_policies.specificEndpoint",
    checked: false,
  });
  fireEvent.click(
    screen.getByRole("radio", {
      name: "gateway_policies.currentWorkspace",
      checked: false,
    }),
  );
  expect(callout.disabled).toBe(false);
  fireEvent.click(callout);
  fireEvent.change(screen.getByLabelText("gateway_policies.fields.id"), {
    target: { value: "audit" },
  });
  fireEvent.change(screen.getByLabelText("gateway_policies.fields.url"), {
    target: { value: "https://audit.example" },
  });
  fireEvent.click(
    screen.getByRole("radio", { name: "gateway_policies.specificEndpoint" }),
  );
  expect(screen.getByText("buttons.save")).toHaveProperty("disabled", true);
  fireEvent.click(
    screen.getByRole("combobox", { name: "gateway_policies.pick" }),
  );
  fireEvent.click(await screen.findByText("chat"));
  fireEvent.click(screen.getByText("buttons.save"));

  await waitFor(() => expect(custom).toHaveBeenCalledOnce());
  expect(custom.mock.calls[0][0]).toMatchObject({
    method: "put",
    url: "/gateway_policies",
    payload: {
      scope_type: "route",
      workspace: "prod",
      target_kind: "endpoint",
      target_name: "chat",
      chain: {
        ...emptyChain(),
        request: [{ id: "audit", url: "https://audit.example" }],
      },
    },
  });
  await waitFor(() =>
    expect(onSaved).toHaveBeenCalledWith({
      scope_type: "route",
      workspace: "prod",
      target_kind: "endpoint",
      target_name: "chat",
    }),
  );
});

it("retains scope on Back, then carries the prompt but resets placement and suggested ID across targets", async () => {
  const peer = { id: "system-prompt-1", url: "https://audit.example" };
  const base = {
    workspace: "prod",
    created_at: "",
    updated_at: "",
    chain: { ...emptyChain(), request: [peer] },
  };
  render(
    <Refine
      dataProvider={{ default: provider() }}
      options={{ disableTelemetry: true }}
    >
      <PolicyCreationSheet
        workspace="prod"
        rows={[
          { ...base, id: 1, scope_type: "workspace" },
          {
            ...base,
            id: 2,
            scope_type: "route",
            target_kind: "endpoint",
            target_name: "chat",
            chain: { ...emptyChain(), request: [{ ...peer, id: "other" }] },
          },
        ]}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    </Refine>,
  );
  fireEvent.click(screen.getByText("gateway_policies.currentWorkspace"));
  fireEvent.click(screen.getByText("gateway_policies.types.content_guardrail"));
  fireEvent.click(
    screen.getByRole("button", { name: "gateway_policies.backToTypes" }),
  );
  fireEvent.click(screen.getByText("gateway_policies.types.system_prompt"));
  fireEvent.change(
    screen.getByRole("textbox", { name: /gateway_policies.fields.prefix/ }),
    { target: { value: "Be brief" } },
  );
  fireEvent.click(
    screen.getByRole("button", { name: "gateway_policies.up:system-prompt-2" }),
  );
  fireEvent.click(screen.getByText("gateway_policies.specificEndpoint"));
  fireEvent.click(screen.getByRole("combobox"));
  fireEvent.click(await screen.findByText("chat"));
  screen.getByDisplayValue("Be brief");
  screen.getByRole("button", { name: "gateway_policies.moveBefore:other" });
  fireEvent.change(screen.getByDisplayValue("system-prompt-1"), {
    target: { value: "custom-name" },
  });
  fireEvent.click(screen.getByText("gateway_policies.currentWorkspace"));
  screen.getByDisplayValue("custom-name");
});
