import { render, screen } from "@testing-library/react";
import { describe, it } from "vitest";
import { AlertSeverityBadge } from "./AlertSeverityBadge";

describe("AlertSeverityBadge", () => {
  it("shows the translated severity", () => {
    render(<AlertSeverityBadge severity="critical" />);
    screen.getByText("alerts.severities.critical");
  });
});
