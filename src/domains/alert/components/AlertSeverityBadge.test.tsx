import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AlertSeverityBadge } from "./AlertSeverityBadge";

describe("AlertSeverityBadge", () => {
  it("shows the severity as a badge", () => {
    render(<AlertSeverityBadge severity="critical" />);
    screen.getByText("critical");
  });

  it("shows the empty value when there is no severity", () => {
    render(<AlertSeverityBadge severity="" />);
    expect(screen.queryByText("critical")).toBeNull();
    screen.getByText("-");
  });
});
