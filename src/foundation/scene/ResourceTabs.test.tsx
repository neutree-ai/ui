import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const resources = vi.hoisted(() => [
  {
    name: "reports",
    list: "/:workspace/reports",
    meta: { label: "Reports", requiredPermission: "report:read" },
  },
  {
    name: "report_targets",
    list: "/report-targets",
    meta: {
      label: "Report Targets",
      parent: "reports",
      hide: true,
      requiredPermission: "report_target:read",
      permissionScope: "global",
    },
  },
  { name: "other", list: "/other", meta: { label: "Other" } },
]);
const page = vi.hoisted(() => ({ name: "reports" }));

vi.mock("@refinedev/core", () => ({
  useNavigation: () => ({
    listUrl: ({ list }: { list: string }, meta: { workspace: string }) =>
      list.replace(":workspace", meta.workspace),
  }),
  useResource: () => ({
    resource: resources.find(({ name }) => name === page.name),
    resources,
  }),
}));

vi.mock("@/foundation/components/Link", () => ({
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
import { ResourceTabs } from "./ResourceTabs";

const allow = (...granted: string[]) =>
  vi.mocked(useScopedPermission).mockImplementation((permission) => ({
    allowed: granted.includes(permission as string),
    isLoading: false,
  }));

const tabs = () =>
  screen
    .getAllByRole("link")
    .map((link) => [
      link.textContent,
      link.getAttribute("href"),
      link.getAttribute("aria-current"),
    ]);

describe("ResourceTabs", () => {
  beforeEach(() => allow("report:read", "report_target:read"));

  it.each([
    ["reports", "page", null],
    ["report_targets", null, "page"],
  ])("on %s links every page of the entry", (name, own, hidden) => {
    page.name = name;
    render(<ResourceTabs />);
    expect(tabs()).toEqual([
      ["Reports", "/team-a/reports", own],
      ["Report Targets", "/report-targets", hidden],
    ]);
  });

  it("leaves out a page the user may not open", () => {
    page.name = "report_targets";
    allow("report_target:read");
    render(<ResourceTabs />);
    expect(tabs()).toEqual([["Report Targets", "/report-targets", "page"]]);
    expect(useScopedPermission).toHaveBeenCalledWith(
      "report_target:read",
      "global",
    );
  });
});
