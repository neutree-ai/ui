import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import {
  type OverviewRow,
  UsageScopeOverview,
} from "@/pages/model-usage/components/UsageScopeOverview";
import {
  APPLICATIONS_KEY,
  departmentEntries,
  UNASSIGNED_KEY,
} from "@/pages/model-usage/lib/usage-scope";

const row = (key: string, name: string, total: number): OverviewRow => ({
  key,
  name,
  description: null,
  prompt: total,
  completion: 0,
  total,
  requests: 1,
  target: null,
});

const renderOverview = (departments: OverviewRow[], total: number) =>
  render(
    <MemoryRouter>
      <UsageScopeOverview
        departments={departments}
        teams={[]}
        scenarios={[]}
        total={total}
        teamsLoading={false}
        noTeams={false}
        noScenarios={false}
        onOpen={() => {}}
        onViewDepartments={() => {}}
        onViewTeams={() => {}}
      />
    </MemoryRouter>,
  );

describe("UsageScopeOverview departments", () => {
  it("lists no applications and shares the platform total", () => {
    // Applications used 99.7% of the platform, the users under no
    // department 0.3%.
    const breakdown = [
      row(APPLICATIONS_KEY, "Applications (no department)", 997),
      row(UNASSIGNED_KEY, "No department", 3),
    ];
    renderOverview(departmentEntries(breakdown), 1000);

    const card = screen.getByTestId("usage-overview-departments");
    within(card).getByText("No department");
    within(card).getByText("0.3%");
    expect(within(card).queryByText("Applications (no department)")).toBeNull();
    expect(within(card).queryByText("100.0%")).toBeNull();
  });
});
