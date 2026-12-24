import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { makeAlert } from "@/domains/alert/testing/builders";
import type { Alert } from "@/domains/alert/types";
import { AlertDetailDrawer } from "./AlertDetailDrawer";

const renderDrawer = (alert: Alert) =>
  render(
    <TooltipProvider>
      <AlertDetailDrawer alert={alert} onClose={vi.fn()} />
    </TooltipProvider>,
  );

// The endpoint link needs Refine's router; this test is about the notice.
vi.mock("@/domains/alert/components/AlertEndpointLink", () => ({
  AlertEndpointLink: () => null,
}));

describe("AlertDetailDrawer", () => {
  it("warns that a stale alert's state is unknown", () => {
    renderDrawer(makeAlert({ state: "stale" }));

    within(screen.getByTestId("alert-stale-notice")).getByText(
      "alerts.detail.staleNotice",
    );
  });

  it("has no notice for a firing alert", () => {
    renderDrawer(makeAlert());

    screen.getByTestId("alert-detail-drawer");
    expect(screen.queryByTestId("alert-stale-notice")).toBeNull();
  });
});
