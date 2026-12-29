import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

const resources = vi.hoisted(() => [
  { name: "dashboard", list: "/dashboard", meta: {} },
  {
    name: "reports",
    list: "/:workspace/reports",
    meta: { requiredPermission: "report:read", permissionScope: "workspace" },
  },
  { name: "report_targets", list: "/report-targets", meta: {} },
]);

vi.mock("@refinedev/core", async (importOriginal) => ({
  matchResourceFromRoute: (
    await importOriginal<typeof import("@refinedev/core")>()
  ).matchResourceFromRoute,
  useBreadcrumb: () => ({
    breadcrumbs: [
      { label: "Observability" },
      { label: "Reports", href: "/team-a/reports" },
      { label: "Report Targets", href: "/report-targets" },
      { label: "Show" },
    ],
  }),
  useRefineContext: () => ({ hasDashboard: false }),
  useResource: () => ({ resources }),
}));

vi.mock("./Link", () => ({
  Link: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

vi.mock("@/foundation/hooks/use-workspace", () => ({
  useWorkspace: () => ({ current: "team-a" }),
}));

vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useScopedPermission: vi.fn(),
}));

import { useScopedPermission } from "@/foundation/hooks/use-has-permission";
import { AppBreadcrumbs } from "./AppBreadcrumbs";

it.each([
  [true, ["/team-a/reports", "/report-targets"]],
  [false, ["/report-targets"]],
  [undefined, ["/report-targets"]],
])(
  "parent page allowed %s: the trail keeps every level and links %j",
  (allowed, links) => {
    vi.mocked(useScopedPermission).mockImplementation((permission) => ({
      allowed: permission === "report:read" ? allowed : true,
      isLoading: allowed === undefined,
    }));
    const { container } = render(<AppBreadcrumbs />);
    screen.getByText("Reports");
    screen.getByText("Report Targets");
    expect(
      [...container.querySelectorAll("a")].map((a) => a.getAttribute("href")),
    ).toEqual(links);
  },
);
