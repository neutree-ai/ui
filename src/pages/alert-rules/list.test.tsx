import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAlertRules } from "@/domains/alert-rule/hooks/use-alert-rules";
import type { AlertRule } from "@/domains/alert-rule/types";
import { AlertRulesList } from "./list";

vi.mock("@/domains/alert-rule/hooks/use-alert-rules", () => ({
  useAlertRules: vi.fn(),
}));

// DetailFields reaches the table module through ShowPage, and its ESM build
// imports `lodash/isEqual` without an extension; nothing here renders it.
vi.mock("@/foundation/scene/Table", () => ({
  DeleteAction: () => null,
  EditAction: () => null,
}));

vi.mock("@/foundation/scene/ListPage", () => ({
  ListPage: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

const RULE: AlertRule = {
  name: "endpoint-unavailable",
  interval_seconds: 60,
  params: {
    failure_threshold: 3,
    timeout_seconds: 30,
    recheck_interval_seconds: 15,
  },
  alerts: [
    {
      alertname: "EndpointUnavailable",
      severity: "critical",
      labels: ["workspace", "endpoint"],
    },
  ],
};

const serve = (state: Partial<ReturnType<typeof useAlertRules>>) =>
  vi.mocked(useAlertRules).mockReturnValue({
    rules: [],
    isLoading: false,
    isError: false,
    ...state,
  });

beforeEach(() => serve({}));

describe("AlertRulesList", () => {
  it("lists each rule with the alerts it emits from i18n keys and params", () => {
    serve({ rules: [RULE] });
    render(<AlertRulesList />);

    const rule = "alert_rules.rules.endpoint-unavailable";
    screen.getByRole("button", { name: `${rule}.title` });
    screen.getByText(`${rule}.description:3,30,15`);
    screen.getByText("alerts.names.EndpointUnavailable");
    screen.getByText("alerts.severities.critical");
    screen.getByText(/^alert_rules\.interval\.minutes:/);
    expect(screen.queryByText(/\.fire:/)).toBeNull();
  });

  it("opens the rule's detail with each alert's scope and conditions", () => {
    serve({ rules: [RULE] });
    render(<AlertRulesList />);

    const rule = "alert_rules.rules.endpoint-unavailable";
    fireEvent.click(screen.getByRole("button", { name: `${rule}.title` }));

    const drawer = within(screen.getByRole("dialog"));
    drawer.getByText(/^alert_rules\.scope\.perOne:/);
    drawer.getByText(`${rule}.alerts.EndpointUnavailable.fire:3,30,15`);
    drawer.getByText(`${rule}.alerts.EndpointUnavailable.resolve:3,30,15`);
  });

  it("says when the rules cannot be loaded", () => {
    serve({ isError: true });
    render(<AlertRulesList />);

    screen.getByText("alert_rules.loadFailed");
  });
});
