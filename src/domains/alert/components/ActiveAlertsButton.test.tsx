import { useList } from "@refinedev/core";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useHasAnyPermission } from "@/foundation/hooks/use-has-permission";

vi.mock("@refinedev/core", () => ({
  useList: vi.fn(),
  useNavigation: () => ({
    listUrl: (_: string, meta: { workspace: string }) =>
      `/${meta.workspace}/alerts`,
  }),
}));
vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasAnyPermission: vi.fn(),
}));
vi.mock("@/foundation/hooks/use-workspace", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useWorkspace: () => ({ current: "team-a" }),
}));
vi.mock("@/foundation/components/Link", () => ({
  Link: ({ href, children, ...props }: { href: string; children: never }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { ActiveAlertsButton } from "./ActiveAlertsButton";

const setup = (allowed: boolean, total?: number) => {
  vi.mocked(useHasAnyPermission).mockReturnValue({
    allowed,
    isLoading: false,
  });
  vi.mocked(useList).mockReturnValue({
    data: total === undefined ? undefined : { data: [], total },
  } as never);
  render(
    <TooltipProvider>
      <ActiveAlertsButton />
    </TooltipProvider>,
  );
};
const queryEnabled = () =>
  vi.mocked(useList).mock.lastCall?.[0]?.queryOptions?.enabled;

describe("ActiveAlertsButton", () => {
  beforeEach(() => vi.mocked(useList).mockClear());

  it("links the workspace's active alert count to the alert list", () => {
    setup(true, 2);

    const link = screen.getByRole("link", { name: "alerts.activeCount:2" });
    expect(link.getAttribute("href")).toBe("/team-a/alerts");
    expect(screen.getByTestId("active-alerts-count").textContent).toBe("2");
    expect(queryEnabled()).toBe(true);
  });

  it.each([
    { case: "no active alerts", total: 0 },
    { case: "no answer yet", total: undefined },
  ])("shows the icon without a count for $case", ({ total }) => {
    setup(true, total);

    screen.getByRole("link", { name: "alerts.title" });
    expect(screen.queryByTestId("active-alerts-count")).toBeNull();
  });

  it("shows nothing and asks nothing without alert:read", () => {
    setup(false, 2);

    expect(screen.queryByTestId("active-alerts-button")).toBeNull();
    expect(queryEnabled()).toBe(false);
  });
});
