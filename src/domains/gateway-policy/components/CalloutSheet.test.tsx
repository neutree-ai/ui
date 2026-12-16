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
