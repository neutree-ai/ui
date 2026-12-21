import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";

// Timestamp reaches the real i18n module, which registers the react-i18next
// plugin mocked above and throws on a partial mock.
vi.mock("./Timestamp", () => ({ default: () => null }));

import BaseStatus from "./BaseStatus";

describe("BaseStatus", () => {
  it("renders the placeholder token when no phase has been reported", () => {
    // External endpoints the controller has never reconciled carry no phase.
    render(<BaseStatus translatedPhase="Running" />);
    screen.getByText("-");
    expect(screen.queryByText("Running")).toBeNull();
  });

  it("renders the translated phase when there is one", () => {
    const { container } = render(
      <TooltipProvider delayDuration={0}>
        <BaseStatus phase="Running" translatedPhase="Running" />
      </TooltipProvider>,
    );
    expect(container.textContent).toContain("Running");
  });

  it("renders no tooltip trigger when there is neither an error nor a transition time", () => {
    render(
      <TooltipProvider delayDuration={0}>
        <BaseStatus phase="firing" translatedPhase="Firing" />
      </TooltipProvider>,
    );
    expect(screen.getByText("Firing").closest("[data-state]")).toBeNull();
  });

  it("renders a tooltip trigger when the status has an error message", () => {
    render(
      <TooltipProvider delayDuration={0}>
        <BaseStatus phase="Failed" translatedPhase="Failed" error_message="x" />
      </TooltipProvider>,
    );
    const trigger = screen.getByText("Failed").closest("[data-state]");
    expect(trigger?.tagName).toBe("BUTTON");
  });
});
