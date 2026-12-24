import { useList } from "@refinedev/core";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@refinedev/core", () => ({
  useList: vi.fn(),
  useNavigation: () => ({
    listUrl: (_: string, meta: { workspace: string }) =>
      `/${meta.workspace}/alerts`,
  }),
}));

vi.mock("@/foundation/components/Link", () => ({
  Link: ({ href, children, ...props }: { href: string; children: never }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { EndpointActiveAlerts } from "./EndpointActiveAlerts";

const serveTotal = (total: number) =>
  vi.mocked(useList).mockReturnValue({ data: { data: [], total } } as never);

const renderFor = (workspace: string | null) =>
  render(<EndpointActiveAlerts endpoint={{ name: "chat", workspace }} />);

describe("EndpointActiveAlerts", () => {
  beforeEach(() => serveTotal(2));

  it("links the count to the endpoint's alerts", () => {
    renderFor("team-a");

    const link = screen.getByRole("link", { name: "alerts.activeCount:2" });
    expect(link.getAttribute("href")).toBe("/team-a/alerts?endpoint=chat");
  });

  it.each([
    { workspace: "team-a", total: 0 },
    { workspace: null, total: 2 },
  ])(
    "shows nothing for workspace $workspace with $total alerts",
    ({ workspace, total }) => {
      serveTotal(total);
      renderFor(workspace);

      expect(screen.queryByTestId("endpoint-active-alerts")).toBeNull();
    },
  );
});
