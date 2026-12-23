import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CalloutSheet } from "./CalloutSheet";

it("reveals invalid timeout and preserves parameters and default inspection on apply", () => {
  const onApply = vi.fn();
  const initial = {
    id: "guard",
    url: "https://guard.example",
    params: { nested: [1, true] },
    required_revision: "r4",
  };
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
  const timeout = screen.getByLabelText("gateway_policies.fields.timeout_ms", {
    exact: false,
  });
  fireEvent.change(timeout, { target: { value: "10001" } });
  fireEvent.click(screen.getByText("gateway_policies.advanced"));
  fireEvent.click(screen.getByText("buttons.save"));
  screen.getByText("gateway_policies.errors.range");
  expect(onApply).not.toHaveBeenCalled();
  fireEvent.change(
    screen.getByRole("spinbutton", {
      name: /gateway_policies.fields.timeout_ms/,
    }),
    { target: { value: "600" } },
  );
  const text = screen.getByRole("checkbox", {
    name: "gateway_policies.blocks.text",
    checked: true,
  });
  const toolUse = screen.getByRole("checkbox", {
    name: "gateway_policies.blocks.tool_use",
  });
  expect(text).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByText("buttons.save"));
  expect(onApply.mock.calls[0][0]).toStrictEqual({
    ...initial,
    timeout_ms: 600,
    fail_mode: "close",
  });

  fireEvent.click(toolUse);
  expect(text).toHaveProperty("disabled", false);
  fireEvent.click(text);
  expect(toolUse).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByText("buttons.save"));
  expect(onApply).toHaveBeenLastCalledWith({
    ...initial,
    timeout_ms: 600,
    fail_mode: "close",
    inspect_blocks: ["tool_use"],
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
  fireEvent.click(screen.getByText("buttons.save"));
  expect(onApply).toHaveBeenCalledWith(
    expect.objectContaining({ clear_credential: true }),
  );
  fireEvent.change(credential, { target: { value: "replacement" } });
  fireEvent.click(screen.getByText("buttons.save"));
  expect(onApply).toHaveBeenLastCalledWith({
    ...initial,
    fail_mode: "close",
    url: "https://other.example",
    credential: "replacement",
  });
});

it("asks before discarding a changed callout", () => {
  const onClose = vi.fn();
  render(
    <CalloutSheet
      stage="request"
      initial={{ id: "guard", url: "https://guard.example" }}
      otherIds={[]}
      onClose={onClose}
      onApply={vi.fn()}
    />,
  );

  fireEvent.change(screen.getByLabelText("gateway_policies.fields.id"), {
    target: { value: "changed" },
  });
  fireEvent.click(screen.getByText("buttons.cancel"));

  screen.getByText("gateway_policies.discardPrompt");
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("gateway_policies.discardChanges"));
  expect(onClose).toHaveBeenCalledTimes(1);
});
