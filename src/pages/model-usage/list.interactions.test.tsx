import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KeyUsageFilter } from "@/domains/api-key/hooks/use-workspace-usage";
import type {
  ApiUsageRecord,
  GroupUsageKind,
  GroupUsageRecord,
} from "@/domains/api-key/types";
import type { OrgUnit, Team } from "@/domains/organization/types";
import { ModelUsageList } from "@/pages/model-usage/list";

const renderPage = (url = "/") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ModelUsageList />
    </MemoryRouter>,
  );

// The page asks for a range ending today, so the fixtures' usage is dated today.
const { USAGE_DAY } = vi.hoisted(() => ({
  USAGE_DAY: new Date().toISOString().slice(0, 10),
}));

// Page wiring: which usage the page asks for in each scope, and that every
// panel shows that scope. The breakdown arithmetic is covered in
// lib/usage-scope.test.ts.
const translate = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}(${Object.values(options).join(",")})` : key;

vi.mock("@/foundation/lib/i18n", () => ({
  useTranslation: () => ({ t: translate }),
}));

vi.mock("@refinedev/core", () => ({
  useParsed: () => ({ params: { workspace: "default" } }),
}));

// The chart library measures itself, which jsdom cannot do. A chart that
// accepts clicks offers a button that picks a day, as clicking a bar does.
vi.mock("recharts", () => {
  const passthrough = ({ children }: { children?: ReactNode }) => (
    <div>{children}</div>
  );
  const Chart = ({
    children,
    onClick,
  }: {
    children?: ReactNode;
    onClick?: (state: { activeLabel?: string }) => void;
  }) => (
    <div>
      {onClick ? (
        <button
          type="button"
          onClick={() => onClick({ activeLabel: USAGE_DAY })}
        >
          pick-day
        </button>
      ) : null}
      {children}
    </div>
  );
  return {
    Bar: ({ name }: { name?: string }) => (
      <span data-testid="trend-bar">{name}</span>
    ),
    BarChart: Chart,
    CartesianGrid: passthrough,
    Cell: passthrough,
    Legend: () => null,
    Line: ({ name, dataKey }: { name?: string; dataKey?: string }) => (
      <span data-testid="trend-line" data-key={dataKey}>
        {name}
      </span>
    ),
    LineChart: Chart,
    ResponsiveContainer: passthrough,
    Tooltip: () => null,
    XAxis: () => null,
    YAxis: () => null,
  };
});

vi.mock("@/foundation/scene/ListPage", () => ({
  ListPage: ({
    children,
    extra,
    title,
  }: {
    children?: ReactNode;
    extra?: ReactNode;
    title?: ReactNode;
  }) => (
    <main>
      <h1>{title}</h1>
      {extra}
      {children}
    </main>
  ),
}));

vi.mock("@/foundation/role/DateRangePicker", async () => {
  const actual = await vi.importActual<
    typeof import("@/foundation/role/DateRangePicker")
  >("@/foundation/role/DateRangePicker");
  return { ...actual, DateRangePicker: () => null };
});

let canReadAll = false;
let canReadSubtree = false;
let canCreateTeam = false;
let hasOrg = true;
// Extra Teams in the platform's usage, to overflow the Team chart's top five.
let extraTeams = 0;
// The Teams whose usage the caller reads through a Team-scoped grant.
let usageTeamIds: number[] = [];
vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasGlobalPermission: (permission: string) => ({
    allowed: permission === "team:create" ? canCreateTeam : canReadAll,
    isLoading: false,
  }),
  useHasPermission: () => ({ allowed: canReadSubtree, isLoading: false }),
}));

// rnd ── ml, and market.
const orgUnits = [
  { id: 1, path: "/1/", metadata: { name: "rnd", display_name: "R&D" } },
  { id: 2, path: "/1/2/", metadata: { name: "ml", display_name: "ML" } },
  { id: 3, path: "/3/", metadata: { name: "market", display_name: "Market" } },
].map((u) => ({ ...u, spec: { identity_source: "ldap" } }));
vi.mock("@/domains/organization/hooks/use-organization", async () => {
  const { orgTreeIndex, teamIndex } = await import(
    "@/domains/organization/lib/org-tree"
  );
  return {
    // As get_readable_usage_org_units: the departments of a usage reader.
    useReadableUsageOrgTree: (enabled: boolean) =>
      orgTreeIndex(enabled && hasOrg ? (orgUnits as OrgUnit[]) : []),
    // As get_readable_usage_teams: every Team for a global reader.
    useReadableUsageTeams: () =>
      teamIndex(
        (canReadAll && hasOrg
          ? teams
          : teams.filter((team) =>
              usageTeamIds.includes(team.id),
            )) as unknown as Team[],
      ),
    useTeams: () => ({ data: { data: teams } }),
    // rnd's direct members: u2, and u5 who used nothing. Team A: u1.
    useOrgUnitMembers: (id: number | undefined) => ({
      members: id === 1 ? [member("u2", "u2-name"), member("u5", "Idle")] : [],
    }),
    useTeamMembers: (id: number | undefined) => ({
      members: id === 7 ? [member("u1", "u1-name")] : [],
    }),
  };
});

vi.mock("@/domains/service-account/hooks/use-service-accounts", () => ({
  // sa1 belongs to Team A, sa-launch to the scenario Launch.
  useAllServiceAccounts: () => ({
    data: {
      data: [
        { id: "sa1", team_id: 7, metadata: { name: "sa1" } },
        { id: "sa-launch", team_id: 9, metadata: { name: "sa-launch" } },
      ],
    },
  }),
}));

const teams = [
  { id: 7, metadata: { name: "team-a", display_name: "Team A" } },
  { id: 8, metadata: { name: "team-b", display_name: "Team B" } },
  {
    id: 9,
    metadata: {
      name: "launch",
      display_name: "Launch",
      labels: { "neutree.ai/team-kind": "project" },
    },
  },
];
const member = (id: string, name: string) => ({
  user_id: id,
  user_profiles: { id, metadata: { name } },
});

const group = (
  kind: GroupUsageKind,
  name: string,
  usage: number,
  model = "qwen",
): GroupUsageRecord => ({
  date: USAGE_DAY,
  kind,
  name,
  display_name: `${name}-name`,
  workspace: "default",
  endpoint_type: "endpoint",
  endpoint_name: "chat",
  model_name: model,
  requests: usage / 10,
  usage,
  prompt_tokens: usage * 0.8,
  completion_tokens: usage * 0.2,
});

type Filter = {
  orgUnit?: string;
  team?: string;
  name?: string;
  direct?: boolean;
};

// What get_usage_by_group answers. u1 used qwen in ml, u2 llama in rnd
// itself, u3 qwen in no department; Team A's application sa1 used qwen.
const answer = (kind: GroupUsageKind, filter: Filter): GroupUsageRecord[] => {
  const key = `${kind}:${filter.orgUnit ?? filter.team ?? ""}${filter.direct ? ":direct" : ""}`;
  const answers: Record<string, GroupUsageRecord[]> = {
    "User:": [
      group("User", "u1", 300),
      group("User", "u2", 100, "llama"),
      group("User", "u3", 50),
    ],
    "OrgUnit:": [
      group("OrgUnit", "rnd", 300),
      group("OrgUnit", "rnd", 100, "llama"),
      group("OrgUnit", "ml", 300),
    ],
    "User:rnd": [group("User", "u1", 300), group("User", "u2", 100, "llama")],
    "OrgUnit:rnd": [
      group("OrgUnit", "rnd", 300),
      group("OrgUnit", "rnd", 100, "llama"),
      group("OrgUnit", "ml", 300),
    ],
    "User::direct": [group("User", "u3", 50)],
    "User:rnd:direct": [group("User", "u2", 100, "llama")],
    "Team:": [
      group("Team", "team-a", 250),
      group("Team", "launch", 120),
      ...Array.from({ length: extraTeams }, (_, i) =>
        group("Team", `extra-${i}`, 10 + i),
      ),
    ],
    "Team:rnd": [group("Team", "team-a", 250)],
    // u1's usage while in Team A, part of their 300.
    "User:team-a": [group("User", "u1", 120)],
    "ServiceAccount:": [group("ServiceAccount", "sa1", 80)],
    "ServiceAccount:team-a": [group("ServiceAccount", "sa1", 30)],
  };
  // No Teams, so none has usage.
  const rows = (kind === "Team" && !hasOrg ? [] : answers[key]) ?? [];
  return filter.name ? rows.filter((r) => r.name === filter.name) : rows;
};

const groupCalls: string[] = [];
const refetch = vi.fn();
const query = (usageData: unknown[]) => ({
  usageData,
  isLoading: false,
  error: null,
  refetch,
});

vi.mock("@/domains/api-key/hooks/use-group-usage", () => ({
  useGroupUsage: (
    workspace: string | undefined,
    _start: string,
    _end: string,
    kind: GroupUsageKind,
    filters: Filter[],
    enabled = true,
  ) => {
    if (!workspace || !enabled) return query([]);
    for (const filter of filters) {
      groupCalls.push(`${kind}:${JSON.stringify(filter)}`);
    }
    return query(filters.flatMap((filter) => answer(kind, filter)));
  },
}));

const keyRow = (
  id: string,
  usage: number,
  name: string | null = id,
): ApiUsageRecord => ({
  date: USAGE_DAY,
  api_key_id: id,
  api_key_name: name,
  endpoint_type: "endpoint",
  endpoint_name: "chat",
  model_name: "qwen",
  workspace: "default",
  usage,
  prompt_tokens: usage * 0.8,
  completion_tokens: usage * 0.2,
});
let keyFetched = false;
const keyGroups: (KeyUsageFilter | undefined)[] = [];
vi.mock("@/domains/api-key/hooks/use-workspace-usage", () => ({
  useWorkspaceUsage: (
    workspace: string | undefined,
    _start: string,
    _end: string,
    enabled = true,
    group?: KeyUsageFilter,
  ) => {
    const fetched = !!workspace && enabled;
    keyFetched ||= fetched;
    if (fetched) keyGroups.push(group);
    // A group's usage includes a member's key that was deleted since.
    const rows = group
      ? [keyRow("key-a", 70), keyRow("0123abcd-dead-key", 20, null)]
      : [keyRow("key-a", 70), keyRow("key-b", 30)];
    return query(fetched ? rows : []);
  },
}));

beforeEach(() => {
  canReadAll = false;
  canReadSubtree = false;
  canCreateTeam = false;
  hasOrg = true;
  extraTeams = 0;
  usageTeamIds = [];
  keyFetched = false;
  keyGroups.length = 0;
  groupCalls.length = 0;
  refetch.mockClear();
});

const summary = (card: string) =>
  screen.getByTestId(`usage-summary-${card}`).textContent;

const tabs = () => screen.getAllByRole("tab").map((tab) => tab.textContent);

const openTab = (label: string) =>
  fireEvent.mouseDown(screen.getByRole("tab", { name: label }), { button: 0 });

const tableRows = () =>
  Array.from(
    screen.getByRole("tabpanel").querySelectorAll("tbody tr"),
    (row) => row.querySelector("td")?.textContent,
  );

// The "who" cell of each row in the daily detail.
const detailWho = () =>
  Array.from(
    screen.getByRole("tabpanel").querySelectorAll("tbody tr"),
    (row) => row.querySelectorAll("td")[1]?.textContent,
  );

const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
// The heading's text: the title, the scope's name and its type tag.
const headingOf = (...parts: string[]) => parts.join("");

const scopeButton = (name: string) =>
  within(screen.getByRole("complementary")).getByRole("button", { name });

describe("a reader of their own API keys", () => {
  it("counts the keys, with no scope to pick", () => {
    renderPage();

    expect(keyFetched).toBe(true);
    expect(groupCalls).toEqual([]);
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(summary("total")).toContain("100");
    // Key usage carries no request count.
    expect(screen.queryByTestId("usage-summary-requests")).toBeNull();
    expect(tabs()).toEqual([
      "model_usage.tabs.apiKeys",
      "model_usage.tabs.detail",
    ]);
    expect(tableRows()).toEqual(["key-a", "key-b"]);
  });
});

describe("a platform without departments or Teams", () => {
  beforeEach(() => {
    canReadAll = true;
    hasOrg = false;
  });

  it("points a Team creator to the organization page", () => {
    canCreateTeam = true;
    renderPage();

    screen.getByText("model_usage.scope.empty");
    expect(
      screen
        .getByRole("link", { name: "model_usage.scope.goToOrganization" })
        .getAttribute("href"),
    ).toBe("/organization");
  });

  it("says there are no Teams or scenarios, and where to make them", () => {
    renderPage();

    screen.getByText("model_usage.overview.noTeams");
    screen.getByText("model_usage.overview.noScenarios");
    const links = screen.getAllByRole("link", {
      name: "model_usage.overview.goToTeams",
    });
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/organization?tab=teams",
      "/organization?tab=teams",
    ]);
  });

  it("only says so to everyone else", () => {
    renderPage();

    screen.getByText("model_usage.scope.empty");
    expect(
      screen.queryByRole("link", {
        name: "model_usage.scope.goToOrganization",
      }),
    ).toBeNull();
  });
});

describe("a reader of the whole platform", () => {
  beforeEach(() => {
    canReadAll = true;
  });

  it("opens on the platform, by department, with its applications", () => {
    renderPage();

    expect(groupCalls).toContain("User:{}");
    expect(groupCalls).toContain("ServiceAccount:{}");
    expect(groupCalls).toContain("OrgUnit:{}");
    expect(groupCalls).toContain('User:{"direct":true}');
    expect(summary("total")).toContain("530");
    expect(summary("requests")).toContain("53");
    expect(summary("requests")).toContain("model_usage.summary.activity(3,1)");
    expect(tabs()).toEqual([
      "model_usage.tabs.overview",
      "model_usage.tabs.departments",
      "model_usage.tabs.teams",
      "model_usage.tabs.applications",
      "model_usage.tabs.apiKeys",
      "model_usage.tabs.detail",
    ]);
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe(
      "model_usage.tabs.overview",
    );
    // Applications belong to no department, so they have their own tab.
    openTab("model_usage.tabs.departments");
    expect(tableRows()).toEqual(["R&D", "model_usage.scope.unassigned"]);
    openTab("model_usage.tabs.applications");
    expect(tableRows()).toEqual([
      "sa1-namemodel_usage.applicationOf.team(Team A)",
    ]);
    // Key usage is fetched only for its tab.
    expect(keyFetched).toBe(false);
  });

  it("names the whole platform in the heading as the bare title", () => {
    renderPage();

    expect(heading()).toBe("model_usage.title");
  });

  it("ranks departments, Teams and scenarios against the platform total", () => {
    renderPage();

    const block = (id: string) =>
      within(screen.getByTestId(`usage-overview-${id}`));
    // Shares are of the platform's 530. The applications belong to no
    // department, so the block leaves them out and sums to less than 100%.
    const departments = block("departments");
    expect(
      departments.getByRole("button", { name: /R&D/ }).textContent,
    ).toContain("75.5%");
    expect(
      departments.getByRole("button", { name: /model_usage.scope.unassigned/ })
        .textContent,
    ).toContain("9.4%");
    expect(
      departments.queryByRole("button", {
        name: /model_usage.scope.applications/,
      }),
    ).toBeNull();
    // The scenario is in its own block, not among the Teams.
    expect(
      block("teams").getByRole("button", { name: /team-a-name/ }).textContent,
    ).toContain("47.2%");
    expect(block("teams").queryByRole("button", { name: /launch/ })).toBeNull();
    expect(
      block("scenarios").getByRole("button", { name: /launch-name/ })
        .textContent,
    ).toContain("22.6%");
    expect(
      screen.getAllByText("model_usage.overview.overlapHint"),
    ).toHaveLength(2);
  });

  it("draws departments, Teams and scenarios as lines on one chart", () => {
    extraTeams = 6;
    renderPage();

    screen.getByText("model_usage.trend.titleMixed");
    // Platform scope loads Team usage whatever the tab.
    expect(groupCalls).toContain("Team:{}");
    const lines = screen
      .getAllByTestId("trend-line")
      .map((line) => line.textContent);
    // Names carry no type; the legend and tooltip tag it.
    expect(lines).toContain("R&D");
    expect(lines).toContain("model_usage.scope.applications");
    expect(lines).toContain("team-a-name");
    expect(lines).toContain("launch-name");
    // 8 Teams and scenarios: five get a line, three fold into one.
    expect(
      screen
        .getAllByTestId("trend-line")
        .filter((line) => line.dataset.key?.startsWith("team:")),
    ).toHaveLength(5);
    expect(lines).toContain("model_usage.trend.otherTeams(3)");
  });

  it("stacks departments only in the bar view, and says so", () => {
    renderPage();

    fireEvent.click(
      screen.getByRole("button", { name: "model_usage.chart.bar" }),
    );

    screen.getByText("model_usage.trend.barHint");
    screen.getByText(
      "model_usage.daily.titleByGroup(model_usage.series.department)",
    );
    expect(
      screen
        .getAllByTestId("trend-bar")
        .map((bar) => bar.textContent)
        .some((name) => name?.includes("team-a-name")),
    ).toBe(false);
  });

  it("scopes the page to a Team or scenario picked in the overview", () => {
    renderPage();

    fireEvent.click(
      within(screen.getByTestId("usage-overview-scenarios")).getByRole(
        "button",
        { name: /launch-name/ },
      ),
    );

    expect(groupCalls).toContain('User:{"team":"launch"}');
    expect(heading()).toBe(
      headingOf("model_usage.title", "Launch", "model_usage.typeTag.scenario"),
    );
  });

  it("names a Team or a department in the heading", () => {
    renderPage();

    fireEvent.click(scopeButton("Team A"));
    expect(heading()).toBe(
      headingOf("model_usage.title", "Team A", "model_usage.typeTag.team"),
    );

    fireEvent.click(scopeButton("R&D"));
    expect(heading()).toBe(
      headingOf("model_usage.title", "R&D", "model_usage.typeTag.department"),
    );
  });

  it("opens the platform's applications from the URL", () => {
    renderPage("/?scope=applications");

    expect(summary("total")).toContain("80");
    expect(heading()).toBe(
      headingOf("model_usage.title", "model_usage.scope.applications"),
    );
    expect(tabs()).toEqual([
      "model_usage.tabs.applications",
      "model_usage.tabs.detail",
    ]);
    expect(tableRows()).toEqual([
      "sa1-namemodel_usage.applicationOf.team(Team A)",
    ]);

    // An application opens on its keys across the platform, with no group.
    fireEvent.click(screen.getByRole("button", { name: /^sa1-name/ }));
    expect(groupCalls).toContain('ServiceAccount:{"name":"sa1"}');
    expect(summary("total")).toContain("80");
    expect(tabs()).toEqual([
      "model_usage.tabs.apiKeys",
      "model_usage.tabs.detail",
    ]);
    expect(keyGroups).toContainEqual({ serviceAccount: "sa1" });
    // Its keys add up to its total, so nothing is left unattributed.
    expect(screen.queryByTestId("usage-key-coverage-hint")).toBeNull();

    const crumbs = within(
      screen.getByRole("navigation", { name: "model_usage.scope.title" }),
    );
    fireEvent.click(
      crumbs.getByRole("button", { name: "model_usage.scope.applications" }),
    );
    expect(tabs()).toEqual([
      "model_usage.tabs.applications",
      "model_usage.tabs.detail",
    ]);
  });

  it("opens the users under no department from the breakdown", () => {
    renderPage();
    openTab("model_usage.tabs.departments");

    fireEvent.click(
      screen.getByRole("button", { name: "model_usage.scope.unassigned" }),
    );

    expect(summary("total")).toContain("50");
    expect(heading()).toBe(
      headingOf("model_usage.title", "model_usage.scope.unassigned"),
    );
    expect(tabs()).toEqual([
      "model_usage.tabs.users",
      "model_usage.tabs.apiKeys",
      "model_usage.tabs.detail",
    ]);
    expect(tableRows()).toEqual(["u3-name"]);

    // A user opened from there leads back to it.
    fireEvent.click(screen.getByRole("button", { name: "u3-name" }));
    const crumbs = within(
      screen.getByRole("navigation", { name: "model_usage.scope.title" }),
    );
    fireEvent.click(
      crumbs.getByRole("button", { name: "model_usage.scope.unassigned" }),
    );
    expect(tableRows()).toEqual(["u3-name"]);
  });

  it("lists the daily detail by user or application, or by API key", () => {
    renderPage();

    openTab("model_usage.tabs.detail");
    expect(keyFetched).toBe(false);
    expect(detailWho()).toEqual([
      "u1-name",
      "u2-name",
      "sa1-namemodel_usage.applicationOf.team(Team A)",
      "u3-name",
    ]);

    fireEvent.click(screen.getByText("model_usage.detail.byKey"));

    expect(keyFetched).toBe(true);
    expect(detailWho()).toEqual(["key-a", "key-b"]);
    screen.getByRole("columnheader", { name: "model_usage.apiKey" });

    fireEvent.click(
      screen.getByText(
        "model_usage.detail.bySubject(model_usage.columns.userOrApplication)",
      ),
    );
    expect(detailWho()).toContain("u1-name");
  });

  it("lists scenarios apart from Teams", () => {
    renderPage();

    const panel = within(screen.getByRole("complementary"));
    within(
      panel.getByRole("region", { name: "model_usage.scope.teams" }),
    ).getByRole("button", { name: "Team A" });
    within(
      panel.getByRole("region", { name: "model_usage.scope.scenarios" }),
    ).getByRole("button", { name: "Launch" });
  });

  it("opens the scope the URL names", () => {
    renderPage("/?team=team-a&tab=apiKey");

    expect(scopeButton("Team A").ariaPressed).toBe("true");
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe(
      "model_usage.tabs.apiKeys",
    );
    expect(keyGroups).toContainEqual({ team: "team-a" });
  });

  it("follows a department picked in the tree on every panel", () => {
    renderPage();

    fireEvent.click(scopeButton("R&D"));

    expect(groupCalls).toContain('User:{"orgUnit":"rnd"}');
    expect(groupCalls).toContain('OrgUnit:{"orgUnit":"rnd"}');
    expect(groupCalls).toContain('User:{"orgUnit":"rnd","direct":true}');
    // One query per scope, not one per child department.
    expect(groupCalls.some((call) => call.includes('"ml"'))).toBe(false);
    expect(summary("total")).toContain("400");
    expect(tabs()).toContain("model_usage.tabs.apiKeys");
    // Direct members without usage are listed too, after the rest.
    expect(tableRows()).toEqual(["ML", "u2-name", "Idle"]);

    openTab("model_usage.tabs.teams");
    expect(groupCalls).toContain('Team:{"orgUnit":"rnd"}');
    expect(tableRows()).toEqual(["team-a-name"]);
  });

  it("counts a Team picked in the panel, by member and application", () => {
    renderPage();

    fireEvent.click(scopeButton("Team A"));

    expect(groupCalls).toContain('User:{"team":"team-a"}');
    expect(groupCalls).toContain('ServiceAccount:{"team":"team-a"}');
    expect(summary("total")).toContain("150");
    expect(tabs()).toEqual([
      "model_usage.tabs.membersAndApplications",
      "model_usage.tabs.apiKeys",
      "model_usage.tabs.detail",
    ]);
    expect(tableRows()).toEqual([
      "u1-name",
      "sa1-namemodel_usage.applicationOf.team(Team A)",
    ]);

    // Opened from the Team, a user counts their usage in the Team only.
    fireEvent.click(screen.getByRole("button", { name: "u1-name" }));
    expect(groupCalls).toContain('User:{"name":"u1","team":"team-a"}');
    expect(summary("total")).toContain("120");
  });

  it("opens a Team from the Team tab", () => {
    renderPage();
    openTab("model_usage.tabs.teams");

    fireEvent.click(screen.getByRole("button", { name: "team-a-name" }));

    expect(groupCalls).toContain('User:{"team":"team-a"}');
  });

  it("opens a user from the breakdown and leads back to the department", () => {
    renderPage();
    fireEvent.click(scopeButton("R&D"));

    fireEvent.click(screen.getByRole("button", { name: "u2-name" }));

    // Their usage recorded under R&D itself.
    expect(groupCalls).toContain(
      'User:{"name":"u2","orgUnit":"rnd","direct":true}',
    );
    expect(summary("total")).toContain("100");
    expect(tabs()).toEqual([
      "model_usage.tabs.apiKeys",
      "model_usage.tabs.detail",
    ]);
    // Their keys' usage, as their row counted it.
    expect(keyGroups).toContainEqual({
      orgUnit: "rnd",
      direct: true,
      user: "u2",
    });

    const crumbs = within(
      screen.getByRole("navigation", { name: "model_usage.scope.title" }),
    );
    fireEvent.click(crumbs.getByRole("button", { name: "R&D" }));
    expect(summary("total")).toContain("400");
  });

  it("narrows every panel to the model picked in the distribution", () => {
    renderPage();
    openTab("model_usage.tabs.departments");

    fireEvent.click(screen.getByRole("button", { name: /^llama/ }));

    expect(summary("total")).toContain("100");
    expect(tableRows()).toEqual(["R&D"]);
  });

  it("scopes the page to the day picked in the chart", () => {
    renderPage();

    fireEvent.click(screen.getAllByRole("button", { name: "pick-day" })[0]);

    screen.getByText(
      "model_usage.daily.titleDayByGroup(model_usage.series.department)",
    );
  });
});

describe("a department admin", () => {
  beforeEach(() => {
    canReadSubtree = true;
  });

  it("opens on their first department, without the platform or Teams", () => {
    renderPage();

    expect(groupCalls).not.toContain("User:{}");
    expect(groupCalls).toContain('User:{"orgUnit":"market"}');
    expect(
      within(screen.getByRole("complementary")).queryByRole("button", {
        name: "model_usage.scope.platform",
      }),
    ).toBeNull();
    expect(tabs()).not.toContain("model_usage.tabs.teams");
  });

  it("does not open an application outside a Team", () => {
    renderPage("/?application=sa1");

    expect(groupCalls).not.toContain('ServiceAccount:{"name":"sa1"}');
    expect(keyGroups).not.toContainEqual({ serviceAccount: "sa1" });
  });

  it("does not open the users under no department", () => {
    renderPage("/?scope=unassigned");

    expect(groupCalls).not.toContain('User:{"direct":true}');
  });

  it("lists the API keys used in their department", () => {
    renderPage();

    openTab("model_usage.tabs.apiKeys");

    expect(keyGroups).toContainEqual({ orgUnit: "market" });
    expect(tableRows()).toEqual(["key-a", "model_usage.deletedKey(0123abcd)"]);
    // The keys cover all of the department's usage.
    expect(screen.queryByTestId("usage-key-coverage-hint")).toBeNull();
  });
});

describe("a reader of one Team's usage", () => {
  beforeEach(() => {
    usageTeamIds = [7, 9];
  });

  it("opens on their first Team, and can still pick every key they read", () => {
    renderPage();

    // Teams before scenarios, as the panel lists them.
    expect(groupCalls).toContain('User:{"team":"team-a"}');
    expect(groupCalls).not.toContain('User:{"team":"launch"}');
    expect(scopeButton("Team A").ariaPressed).toBe("true");
    // Only the Teams whose usage they read.
    expect(
      within(screen.getByRole("complementary")).queryByRole("button", {
        name: "Team B",
      }),
    ).toBeNull();

    fireEvent.click(scopeButton("model_usage.scope.visible"));
    expect(scopeButton("model_usage.scope.visible").ariaPressed).toBe("true");
    expect(tabs()).toEqual([
      "model_usage.tabs.apiKeys",
      "model_usage.tabs.detail",
    ]);
  });

  it("opens on a scenario when they read no Team", () => {
    usageTeamIds = [9];
    renderPage();

    expect(groupCalls).toContain('User:{"team":"launch"}');
  });

  it("opens a member on the API keys they own in the Team", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "u1-name" }));

    expect(screen.getByRole("tab", { selected: true }).textContent).toBe(
      "model_usage.tabs.apiKeys",
    );
    expect(keyGroups).toContainEqual({ team: "team-a", user: "u1" });
    expect(tableRows()).toEqual(["key-a", "model_usage.deletedKey(0123abcd)"]);
    // The keys' 90 of the member's 120 in the Team.
    expect(screen.getByTestId("usage-key-coverage-hint").textContent).toBe(
      "model_usage.tabs.apiKeyCoverageHint",
    );
  });

  it("opens an application on its API keys, and leads back to the Team", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: /^sa1-name/ }));

    expect(groupCalls).toContain(
      'ServiceAccount:{"name":"sa1","team":"team-a"}',
    );
    expect(summary("total")).toContain("30");
    expect(tabs()).toEqual([
      "model_usage.tabs.apiKeys",
      "model_usage.tabs.detail",
    ]);
    expect(keyGroups).toContainEqual({ team: "team-a", serviceAccount: "sa1" });
    // Another owner's keys were never asked for.
    expect(keyGroups.some((g) => g?.user)).toBe(false);

    const crumbs = within(
      screen.getByRole("navigation", { name: "model_usage.scope.title" }),
    );
    crumbs.getByText("sa1-name");
    fireEvent.click(crumbs.getByRole("button", { name: "Team A" }));
    expect(summary("total")).toContain("150");
  });

  it("opens the application the URL names", () => {
    renderPage("/?team=team-a&application=sa1&applicationName=Bot");

    expect(scopeButton("Team A").ariaPressed).toBe("true");
    expect(keyGroups).toContainEqual({ team: "team-a", serviceAccount: "sa1" });
    expect(summary("total")).toContain("30");
  });

  it("lists the Team's API keys, and says older usage has no key", () => {
    renderPage();

    openTab("model_usage.tabs.apiKeys");

    expect(keyGroups).toContainEqual({ team: "team-a" });
    expect(tableRows()).toEqual(["key-a", "model_usage.deletedKey(0123abcd)"]);
    // The keys' 90 of the Team's 150.
    expect(screen.getByTestId("usage-key-coverage-hint").textContent).toBe(
      "model_usage.tabs.apiKeyCoverageHint",
    );
  });
});

describe("collapsing the scope panel", () => {
  afterEach(() => vi.unstubAllGlobals());

  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
    canReadAll = true;
  });

  it("folds to a rail, remembers it, and opens again", () => {
    const first = renderPage();
    expect(scopeButton("model_usage.scope.platform")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "model_usage.scope.collapse" }),
    );
    expect(screen.queryByText("model_usage.scope.platform")).toBeNull();
    expect(localStorage.getItem("neutree_model_usage_scope_collapsed")).toBe(
      "1",
    );
    first.unmount();

    renderPage();
    expect(screen.queryByText("model_usage.scope.platform")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "model_usage.scope.expand" }),
    );
    screen.getByText("model_usage.scope.platform");
    expect(localStorage.getItem("neutree_model_usage_scope_collapsed")).toBe(
      "0",
    );
  });
});
