import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, it, vi } from "vitest";
import { useAlertRules } from "@/domains/alert-rule/hooks/use-alert-rules";
import type { AlertRule } from "@/domains/alert-rule/types";
import { AlertRulesList } from "./list";

vi.mock("@/domains/alert-rule/hooks/use-alert-rules", () => ({
  useAlertRules: vi.fn(),
}));

// ShowPage reaches the table module, whose ESM build imports `lodash/isEqual`
// without an extension; nothing here renders a table.
vi.mock("@/foundation/scene/Table", () => ({
  DeleteAction: () => null,
  EditAction: () => null,
}));

vi.mock("@/foundation/scene/ListPage", () => ({
  ListPage: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

const RULE: AlertRule = {
  name: "endpoint-unavailable",
  source: "core:endpoint-unavailable",
  description: "Probes every running endpoint.",
  interval_seconds: 60,
  alerts: [
    {
      alertname: "EndpointUnavailable",
      severity: "critical",
      labels: ["workspace", "endpoint"],
      fire_condition: "3 consecutive probes fail.",
      resolve_condition: "One probe succeeds.",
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
  it("shows each rule with the alerts it emits and their conditions", () => {
    serve({ rules: [RULE] });
    render(<AlertRulesList />);

    screen.getByText("endpoint-unavailable");
    screen.getByText("Probes every running endpoint.");
    screen.getByText("EndpointUnavailable");
    screen.getByText("critical");
    screen.getByText(/^alert_rules\.scope\.perLabels:/);
    screen.getByText("3 consecutive probes fail.");
    screen.getByText("One probe succeeds.");
    screen.getByText(/^alert_rules\.interval\.minutes:/);
  });

  it("says when the rules cannot be loaded", () => {
    serve({ isError: true });
    render(<AlertRulesList />);

    screen.getByText("alert_rules.loadFailed");
  });
});
