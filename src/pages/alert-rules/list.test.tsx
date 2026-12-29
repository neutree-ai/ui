import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAlertRules } from "@/domains/alert-rule/hooks/use-alert-rules";
import { makeAlertRule } from "@/domains/alert-rule/testing/builders";
import { AlertRulesList } from "./list";

vi.mock("@/domains/alert-rule/hooks/use-alert-rules", () => ({
  useAlertRules: vi.fn(),
}));

vi.mock("@/foundation/scene/ListPage", () => ({
  ListPage: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/foundation/scene/ResourceTabs", () => ({
  ResourceTabs: () => <nav data-testid="resource-tabs" />,
}));

const serve = (state: Partial<ReturnType<typeof useAlertRules>>) =>
  vi.mocked(useAlertRules).mockReturnValue({
    rules: [],
    isLoading: false,
    isError: false,
    ...state,
  });

beforeEach(() => serve({}));

describe("AlertRulesList", () => {
  it("offers the other alert pages when there are no rules", () => {
    render(<AlertRulesList />);
    screen.getByTestId("resource-tabs");
  });

  it("lists each rule with the alerts it emits", () => {
    serve({ rules: [makeAlertRule()] });
    render(<AlertRulesList />);

    const rule = "alert_rules.rules.endpoint-unavailable";
    screen.getByRole("button", { name: `${rule}.title` });
    screen.getByText(new RegExp(`^${rule}\\.description:`));
    screen.getByText("alerts.names.EndpointUnavailable");
    screen.getByText("alerts.severities.critical");
    screen.getByText(/^alert_rules\.interval\.minutes:/);
    expect(screen.queryByText(/\.fire:/)).toBeNull();
  });

  it("opens the rule's detail with each alert's scope and conditions", () => {
    serve({ rules: [makeAlertRule()] });
    render(<AlertRulesList />);

    const rule = "alert_rules.rules.endpoint-unavailable";
    fireEvent.click(screen.getByRole("button", { name: `${rule}.title` }));

    const drawer = within(screen.getByRole("dialog"));
    drawer.getByText(/^alert_rules\.scope\.perOne:/);
    drawer.getByText(/\.EndpointUnavailable\.fire:/);
    drawer.getByText(/\.EndpointUnavailable\.resolve:/);
  });

  it("says when the rules cannot be loaded", () => {
    serve({ isError: true });
    render(<AlertRulesList />);

    screen.getByText("alert_rules.loadFailed");
  });
});
