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
  it("names the problem and the file it points at", () => {
    render(<InboxProblemList problems={[problem("sub/a.bin")]} tone="error" />);

    screen.getByText("model_registries.inbox.problems.config_missing");
    screen.getByText("sub/a.bin");
  });

  it("shows no path when the server named none", () => {
    render(<InboxProblemList problems={[problem("  ")]} tone="error" />);

    expect(screen.getByRole("listitem").textContent).toBe(
      "model_registries.inbox.problems.config_missing",
    );
  });

  it("renders nothing without problems", () => {
    render(<InboxProblemList problems={[]} tone="warning" />);

    expect(screen.queryByRole("list")).toBeNull();
  });
});
