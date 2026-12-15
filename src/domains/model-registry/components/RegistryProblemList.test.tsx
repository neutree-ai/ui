import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RegistryProblemList } from "@/domains/model-registry/components/RegistryProblemList";
import type { RegistryProblem } from "@/foundation/model-reference/registry-models";

const problem = (path?: string): RegistryProblem => ({
  code: "config_missing",
  severity: "error",
  message: "m",
  path,
});

describe("RegistryProblemList", () => {
  it("names the problem and the file it points at", () => {
    render(
      <RegistryProblemList problems={[problem("sub/a.bin")]} tone="error" />,
    );

    screen.getByText("model_registries.problems.config_missing");
    screen.getByText("sub/a.bin");
  });

  it("shows no path when the server named none", () => {
    render(<RegistryProblemList problems={[problem("  ")]} tone="error" />);

    expect(screen.getByRole("listitem").textContent).toBe(
      "model_registries.problems.config_missing",
    );
  });

  it("renders nothing without problems", () => {
    render(<RegistryProblemList problems={[]} tone="warning" />);

    expect(screen.queryByRole("list")).toBeNull();
  });
});
