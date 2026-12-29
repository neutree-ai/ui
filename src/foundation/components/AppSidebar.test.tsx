import { render, screen } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { pass } = vi.hoisted(() => ({
  pass: ({ children }: PropsWithChildren) => children,
}));

vi.mock("@/components/ui/sidebar", () => ({
  Sidebar: pass,
  SidebarContent: pass,
  SidebarGroup: pass,
  SidebarGroupContent: pass,
  SidebarGroupLabel: pass,
  SidebarHeader: pass,
  SidebarMenu: pass,
  SidebarMenuButton: pass,
  SidebarMenuItem: pass,
  useSidebar: () => ({ state: "expanded" }),
}));

vi.mock("@/foundation/components/Link", () => ({
  Link: ({ children, href }: PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("@/foundation/hooks/use-workspace", () => ({
  useWorkspace: () => ({ current: "default" }),
}));

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasAnyPermission: vi.fn(),
  useHasWorkspacedPermission: vi.fn(),
  useScopedPermission: vi.fn(),
}));

const settingsMenu = vi.hoisted(() => ({
  name: "settings",
  meta: { title: "Settings" },
  children: [
    {
      name: "identity_sources",
      route: "/identity-sources",
      list: "/identity-sources",
      meta: {
        title: "Identity Sources",
        requiredPermission: "identity_source:read",
      },
      children: [],
    },
    {
      name: "oem_configs",
      route: "/oem-configs",
      list: "/oem-configs",
      meta: { title: "Customize Appearance" },
      children: [],
    },
  ],
}));

const alertingMenu = vi.hoisted(() => ({
  name: "alerting",
  meta: { title: "Alerting" },
  children: [
    {
      name: "alerts",
      route: "/alerts",
      list: "/alerts",
      meta: {
        title: "Alerts",
        requiredPermission: "alert:read",
        permissionScope: "workspace",
      },
      children: [],
    },
    {
      name: "alert_receivers",
      route: "/alert-receivers",
      list: "/alert-receivers",
      meta: {
        title: "Alert Receivers",
        requiredPermission: "alert_receiver:read",
        permissionScope: "global",
      },
      children: [],
    },
  ],
}));

// A menu entry with a page of its own scope hidden under it.
const reportsMenu = vi.hoisted(() => ({
  name: "observability",
  meta: { title: "Observability" },
  children: [
    {
      name: "reports",
      list: "/:workspace/reports",
      meta: {
        title: "Reports",
        requiredPermission: "report:read",
        permissionScope: "workspace",
      },
      children: [],
    },
  ],
}));

const reportTargets = vi.hoisted(() => ({
  name: "report_targets",
  list: "/report-targets",
  meta: {
    parent: "reports",
    hide: true,
    requiredPermission: "report_target:read",
    permissionScope: "global",
  },
}));

vi.mock("@refinedev/core", () => ({
  useMenu: () => ({ menuItems: [settingsMenu, alertingMenu, reportsMenu] }),
  useResourceParams: () => ({ id: undefined }),
  useResource: () => ({ resources: [reportTargets] }),
}));

import {
  useHasAnyPermission,
  useHasWorkspacedPermission,
  useScopedPermission,
} from "@/foundation/hooks/use-has-permission";
import { AppSidebar } from "./AppSidebar";

type Answers = Record<string, boolean | undefined>;

// Any one listed permission held allows; a pending one leaves it undecided.
const answer =
  (granted: Answers) => (permissions?: string | readonly string[]) => {
    const answers = [permissions ?? []].flat().map((name) => granted[name]);
    if (!answers.length || answers.includes(true)) {
      return { allowed: true, isLoading: false };
    }
    return answers.includes(undefined)
      ? { allowed: undefined, isLoading: true }
      : { allowed: false, isLoading: false };
  };

/** `granted` answers in any scope; `global` and `workspaced` answer in their
 * scope (default: as in any scope). */
const permissionState = (
  granted: Answers,
  global: Answers = {},
  workspaced: Answers = {},
) => {
  const inScope = {
    any: answer(granted),
    global: answer({ ...granted, ...global }),
    workspace: answer({ ...granted, ...workspaced }),
  };
  vi.mocked(useHasAnyPermission).mockImplementation(inScope.any);
  vi.mocked(useHasWorkspacedPermission).mockImplementation(inScope.workspace);
  vi.mocked(useScopedPermission).mockImplementation((permission, scope) =>
    inScope[scope ?? "any"](permission),
  );
};

const renderSidebar = () =>
  render(
    <MemoryRouter>
      <AppSidebar />
    </MemoryRouter>,
  );

describe("AppSidebar permission gating", () => {
  beforeEach(() => vi.mocked(useHasAnyPermission).mockReset());

  it("lists a gated resource for a user holding its permission", () => {
    permissionState({ "identity_source:read": true });
    renderSidebar();
    screen.getByText("Identity Sources");
    screen.getByText("Customize Appearance");
  });

  it("hides a gated resource from a user without its permission", () => {
    permissionState({ "identity_source:read": false });
    renderSidebar();
    expect(screen.queryByText("Identity Sources")).toBeNull();
    screen.getByText("Customize Appearance");
  });

  it("hides a group, label included, from a user who may open none of its entries", () => {
    permissionState({
      "identity_source:read": false,
      "alert:read": false,
      "alert_receiver:read": false,
    });
    renderSidebar();
    expect(screen.queryByText(/Alerting/)).toBeNull();
    // Settings also has an entry open to everyone.
    screen.getByText(/Settings/);
  });

  it("shows a group to a user who may open one of its entries", () => {
    permissionState({ "alert:read": false, "alert_receiver:read": true });
    renderSidebar();
    screen.getByText(/Alerting/);
    screen.getByText("Alert Receivers");
    expect(screen.queryByText("Alerts")).toBeNull();
  });

  it("hides an entry that needs a global grant from a user whose grant is scoped", () => {
    permissionState(
      { "alert:read": true, "alert_receiver:read": true },
      { "alert_receiver:read": false },
    );
    renderSidebar();
    screen.getByText("Alerts");
    expect(screen.queryByText("Alert Receivers")).toBeNull();
  });

  it("lists a workspaced entry, and its group, for a grant in a workspace only", () => {
    permissionState(
      { "alert:read": false, "alert_receiver:read": false },
      {},
      { "alert:read": true },
    );
    renderSidebar();
    screen.getByText(/Alerting/);
    screen.getByText("Alerts");
    expect(screen.queryByText("Alert Receivers")).toBeNull();
  });

  it("does not flash a gated resource while the check is pending", () => {
    permissionState({ "identity_source:read": undefined });
    renderSidebar();
    expect(screen.queryByText("Identity Sources")).toBeNull();
  });

  it.each([
    [true, true, "/default/reports"],
    [true, undefined, "/default/reports"],
    [false, true, "/report-targets"],
    // Not decided yet: no entry, even with the hidden page's yes at hand.
    [undefined, true, undefined],
    [false, undefined, undefined],
    [false, false, undefined],
  ])(
    "own page allowed %s, hidden page allowed %s: the entry opens %s",
    (own, hidden, href) => {
      permissionState({ "report:read": own, "report_target:read": hidden });
      renderSidebar();
      const link = screen.queryByRole("link", { name: "Reports" });
      expect(link?.getAttribute("href")).toBe(href);
    },
  );

  it("hides the group when neither the entry nor its hidden page is allowed", () => {
    permissionState({ "report:read": false, "report_target:read": false });
    renderSidebar();
    expect(screen.queryByText(/Observability/)).toBeNull();
  });
});
