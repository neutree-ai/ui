import { useList } from "@refinedev/core";
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeAlert } from "@/domains/alert/testing/builders";
import { useHasAnyPermission } from "@/foundation/hooks/use-has-permission";
import { activity } from "@/foundation/lib/activity";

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
vi.mock("@/foundation/server-locale/use-server-locales", () => ({
  useServerLocales: () => ({ isLoaded: true }),
}));

import { ActiveAlertsActivity } from "./ActiveAlertsActivity";

const feedTotals = () =>
  activity.getSnapshot().feeds.map((feed) => [feed.id, feed.total]);
const queryEnabled = () =>
  vi.mocked(useList).mock.lastCall?.[0]?.queryOptions?.enabled;

describe("ActiveAlertsActivity", () => {
  beforeEach(() => {
    vi.mocked(useList).mockReturnValue({
      data: { data: [makeAlert()], total: 3 },
      isError: false,
    } as never);
  });

  it("feeds the workspace's active alerts to the activity center", () => {
    vi.mocked(useHasAnyPermission).mockReturnValue({
      allowed: true,
      isLoading: false,
    });
    const { unmount } = render(<ActiveAlertsActivity />);

    expect(queryEnabled()).toBe(true);
    expect(feedTotals()).toEqual([["alerts", 3]]);
    expect(activity.getSnapshot().feeds[0].more?.href).toBe("/team-a/alerts");

    unmount();
    expect(feedTotals()).toEqual([]);
  });

  it("asks nothing and shows nothing without alert:read", () => {
    vi.mocked(useHasAnyPermission).mockReturnValue({
      allowed: false,
      isLoading: false,
    });
    render(<ActiveAlertsActivity />);

    expect(queryEnabled()).toBe(false);
    expect(feedTotals()).toEqual([]);
  });
});
