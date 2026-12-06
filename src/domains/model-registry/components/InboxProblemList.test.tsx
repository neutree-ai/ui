import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InboxProblemList } from "@/domains/model-registry/components/InboxProblemList";
import type { RegistryProblem } from "@/foundation/model-reference/registry-models";

const problem = (path?: string): RegistryProblem => ({
  code: "config_missing",
  severity: "error",
  message: "m",
  path,
});

describe("InboxProblemList", () => {
  it.each([
    { label: "shard name", path: "model-00003-of-00005.safetensors" },
    { label: "symlink path", path: "alias.gguf" },
    { label: "nested path", path: "sub/a.bin" },
  ])("shows the $label", ({ path }) => {
    render(<InboxProblemList problems={[problem(path)]} tone="error" />);
    expect(
      screen.getByTestId("inbox-problem-config_missing").textContent,
    ).toContain(path);
  });

  it.each([
    { label: "no path", path: undefined },
    { label: "empty path", path: "" },
    { label: "blank path", path: "  " },
  ])("hides $label", ({ path }) => {
    render(<InboxProblemList problems={[problem(path)]} tone="error" />);
    expect(screen.getByTestId("inbox-problem-config_missing").textContent).toBe(
      "model_registries.inbox.problems.config_missing",
    );
  });

  it("renders nothing without problems", () => {
    const { container } = render(
      <InboxProblemList problems={[]} tone="warning" />,
    );
    expect(container.innerHTML).toBe("");
  });
});
