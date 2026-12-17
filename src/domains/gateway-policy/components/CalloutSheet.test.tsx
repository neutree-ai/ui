import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CalloutSheet } from "./CalloutSheet";

it("hides the fixed response scope and distinguishes inspecting text from rewriting it", () => {
  render(
    <CalloutSheet
      stage="response"
      otherIds={[]}
      onClose={vi.fn()}
      onApply={vi.fn()}
    />,
  );

  expect(
    screen.queryByRole("group", { name: "gateway_policies.fields.input" }),
  ).toBeNull();
  fireEvent.click(screen.getByText("gateway_policies.advanced"));
  screen.getByRole("checkbox", { name: "gateway_policies.blocks.text" });
  screen.getByRole("checkbox", { name: "gateway_policies.options.text" });
});

it("defaults response inspection to text without storing it until changed", () => {
  const onApply = vi.fn();
  const initial = { id: "guard", url: "https://guard.example" };
  render(
    <CalloutSheet
      stage="response"
      initial={initial}
      otherIds={[]}
      onClose={vi.fn()}
      onApply={onApply}
    />,
  );
  fireEvent.click(screen.getByText("gateway_policies.advanced"));
  const text = screen.getByRole("checkbox", {
    name: "gateway_policies.blocks.text",
    checked: true,
  });
  const toolUse = screen.getByRole("checkbox", {
    name: "gateway_policies.blocks.tool_use",
  });
  expect(text).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByText("buttons.apply"));
  expect(onApply.mock.calls[0][0]).toStrictEqual(initial);

  fireEvent.click(toolUse);
  expect(text).toHaveProperty("disabled", false);
  fireEvent.click(text);
  expect(toolUse).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByText("buttons.apply"));
  expect(onApply).toHaveBeenLastCalledWith({
    ...initial,
    inspect_blocks: ["tool_use"],
  });
});

it("keeps conversation mutations until explicitly unchecked and preserves untouched fields", () => {
  const onApply = vi.fn();
  const initial = {
    id: "guard",
    url: "https://guard.example",
    input: "conversation" as const,
    allow_mutations: ["messages", "model"],
    required_revision: "r4",
    extension: { mode: 2 },
  };
  render(
    <CalloutSheet
      stage="request"
      initial={initial}
      otherIds={[]}
      onClose={vi.fn()}
      onApply={onApply}
    />,
  );
  screen.getByRole("group", { name: "gateway_policies.fields.input" });
  fireEvent.click(screen.getByText("gateway_policies.options.metadata"));
  screen.getByText("gateway_policies.errors.mutation");
  fireEvent.click(screen.getByText("buttons.apply"));
  expect(onApply).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("checkbox", { name: "gateway_policies.options.messages" }),
  );
  fireEvent.click(screen.getByText("buttons.apply"));
  expect(onApply).toHaveBeenCalledWith({
    ...initial,
    input: "metadata",
    allow_mutations: ["model"],
  });
});

it("clears or replaces a stored credential and warns on identity changes", () => {
  const onApply = vi.fn();
  const initial = {
    id: "guard",
    url: "https://guard.example",
    has_credential: true,
  };
  render(
    <CalloutSheet
      stage="request"
      initial={initial}
      otherIds={[]}
      onClose={vi.fn()}
      onApply={onApply}
    />,
  );
  const credential = screen.getByPlaceholderText(
    "common.messages.leaveEmptyToKeepValue",
  );
  const warning = "gateway_policies.identityChangeCredentialHint";
  const clear = "gateway_policies.clearCredential";
  const name = screen.getByLabelText("gateway_policies.fields.id");
  fireEvent.change(name, { target: { value: "renamed" } });
  screen.getByText(warning);
  fireEvent.change(name, { target: { value: initial.id } });
  expect(screen.queryByText(warning)).toBeNull();
  fireEvent.change(screen.getByLabelText("gateway_policies.fields.url"), {
    target: { value: "https://other.example" },
  });
  screen.getByText(warning);
  fireEvent.click(screen.getByText(clear));
  expect(screen.queryByText(warning)).toBeNull();
  fireEvent.click(screen.getByText("buttons.undo"));
  screen.getByText(warning);
  fireEvent.change(credential, { target: { value: "first" } });
  expect(screen.queryByText(warning)).toBeNull();
  fireEvent.click(screen.getByText(clear));
  screen.getByText("gateway_policies.credentialWillBeRemoved");
  expect(screen.queryByDisplayValue("first")).toBeNull();
  fireEvent.click(screen.getByText("buttons.apply"));
  expect(onApply).toHaveBeenCalledWith(
    expect.objectContaining({ clear_credential: true }),
  );
  fireEvent.change(credential, { target: { value: "replacement" } });
  fireEvent.click(screen.getByText("buttons.apply"));
  expect(onApply).toHaveBeenLastCalledWith({
    ...initial,
    url: "https://other.example",
    credential: "replacement",
  });
});
