import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";

vi.mock("@/foundation/role/Timestamp", () => ({
  default: ({ timestamp }: { timestamp: string }) => <span>{timestamp}</span>,
}));

import { IdentitySourceStatus } from "./IdentitySourceStatus";

const renderStatus = (
  status: Parameters<typeof IdentitySourceStatus>[0]["status"],
) =>
  render(
    <TooltipProvider>
      <IdentitySourceStatus status={status} />
    </TooltipProvider>,
  );

describe("IdentitySourceStatus", () => {
  it("renders a dash before the controller has written a phase", () => {
    renderStatus(null);
    within(screen.getByTestId("identity-source-status")).getByTestId(
      "empty-value",
    );
  });

  it("shows the phase and, on hover, the failed test and its message", async () => {
    renderStatus({
      phase: "Failed",
      error_message: "LDAP bind failed: invalid credentials",
      last_connection_test: {
        time: "2026-10-08T01:00:00Z",
        ok: false,
        message: "LDAP bind failed: invalid credentials",
      },
    });
    const badge = screen.getByTestId("identity-source-status");
    expect(badge.textContent).toBe("identity_sources.phases.Failed");
    fireEvent.focus(badge);
    await screen.findAllByText("LDAP bind failed: invalid credentials");
    screen.getAllByText(/^identity_sources\.status\.lastTestFailed/);
  });
});
