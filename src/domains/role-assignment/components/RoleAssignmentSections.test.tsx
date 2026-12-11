import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/foundation/scene/ShowButton", () => ({
  ShowButton: ({ children }: { children: ReactNode }) => (
    <span>{children}</span>
  ),
}));
vi.mock("@/foundation/scene/ShowPage", () => ({
  ShowPage: {
    Section: ({
      title,
      actions,
      children,
      ...props
    }: Record<string, ReactNode>) => (
      <section data-testid={props["data-testid"] as string}>
        {title}
        {actions}
        {children}
      </section>
    ),
  },
}));
vi.mock("@/domains/role-assignment/components/UserCell", () => ({
  default: ({ id }: { id: string }) => <span>user:{id}</span>,
}));
vi.mock("@/foundation/hooks/use-has-permission", () => ({
  useHasGlobalPermission: vi.fn(),
  useHasPermission: vi.fn(),
}));
vi.mock("@/domains/role-assignment/hooks/use-role-assignments", () => ({
  useGroupRoleAssignments: vi.fn(),
  useUserEffectiveRoleAssignments: vi.fn(),
}));

import {
  useGroupRoleAssignments,
  useUserEffectiveRoleAssignments,
} from "@/domains/role-assignment/hooks/use-role-assignments";
import type { RoleAssignment } from "@/domains/role-assignment/types";
import {
  useHasGlobalPermission,
  useHasPermission,
} from "@/foundation/hooks/use-has-permission";
import { GroupRoleAssignments } from "./GroupRoleAssignments";
import { RoleAssignmentSubjectLabel } from "./RoleAssignmentSubjectLabel";
import { UserEffectiveRoleAssignments } from "./UserEffectiveRoleAssignments";

const spec = {
  user_id: null,
  role: "viewer",
  global: true,
  workspace: null,
  org_unit: null,
};

const grant = ({ global, any }: { global: boolean; any: boolean }) => {
  vi.mocked(useHasGlobalPermission).mockReturnValue({
    allowed: global,
    isLoading: false,
  });
  vi.mocked(useHasPermission).mockReturnValue({
    allowed: any,
    isLoading: false,
  });
};

describe("RoleAssignmentSubjectLabel", () => {
  it("reads a spec without subject_kind as a user", () => {
    render(<RoleAssignmentSubjectLabel spec={{ ...spec, user_id: "u-1" }} />);
    screen.getByTestId("subject-kind-User");
    screen.getByText("user:u-1");
  });

  it("renders a group through the page's renderer", () => {
    render(
      <RoleAssignmentSubjectLabel
        spec={{ ...spec, subject_kind: "Team", subject_name: "sre" }}
        renderTeam={(name) => `team:${name}`}
      />,
    );
    screen.getByTestId("subject-kind-Team");
    screen.getByText("team:sre");
  });
});

// The page's renderers, so a raw name and a rendered label differ.
const renderGroup = (kind: "Team" | "OrgUnit", name: string) =>
  render(
    <GroupRoleAssignments
      kind={kind}
      name={name}
      renderTeam={(team) => `team:${team}`}
      renderOrgUnit={(unit) => `dept:${unit}`}
    />,
    { wrapper: MemoryRouter },
  );

describe("GroupRoleAssignments", () => {
  beforeEach(() => {
    vi.mocked(useGroupRoleAssignments).mockReturnValue({
      rows: [
        {
          id: 7,
          metadata: { name: "sre-viewer" },
          spec: {
            ...spec,
            global: false,
            team: "sre",
            subject_kind: "Team",
            subject_name: "sre",
          },
        } as RoleAssignment,
      ],
      isLoading: false,
      error: null,
    });
  });

  it("lists a Team's assignments with a global role_assignment:read", () => {
    grant({ global: true, any: true });
    renderGroup("Team", "sre");
    expect(useGroupRoleAssignments).toHaveBeenCalledWith("Team", "sre", true);
    screen.getByText("sre-viewer");
  });

  it("shows a Team scope through the page's renderer", () => {
    grant({ global: true, any: true });
    renderGroup("Team", "sre");
    expect(screen.getByTestId("role-assignment-scope").textContent).toContain(
      "team:sre",
    );
  });

  it.each([
    { kind: "Team", create: true, teamRead: true, shown: true },
    { kind: "Team", create: true, teamRead: false, shown: false },
    { kind: "Team", create: false, teamRead: true, shown: false },
    { kind: "OrgUnit", create: true, teamRead: true, shown: false },
  ] as const)(
    "$kind with create $create, team:read $teamRead -> new policy link: $shown",
    ({ kind, create, teamRead, shown }) => {
      grant({ global: true, any: true });
      vi.mocked(useHasGlobalPermission).mockImplementation((permission) => ({
        allowed:
          permission === "role_assignment:create"
            ? create
            : permission === "team:read"
              ? teamRead
              : true,
        isLoading: false,
      }));
      renderGroup(kind, "sre");
      const link = screen.queryByRole("link", { name: "buttons.create" });
      expect(link?.getAttribute("href") ?? null).toBe(
        shown ? "/role-assignments/create?team=sre" : null,
      );
    },
  );

  it("hides a Team's assignments from a subtree grant", () => {
    grant({ global: false, any: true });
    renderGroup("Team", "sre");
    expect(screen.queryByTestId("group-role-assignments")).toBeNull();
  });

  it("shows a department's assignments to a subtree grant", () => {
    grant({ global: false, any: true });
    renderGroup("OrgUnit", "rnd");
    screen.getByTestId("group-role-assignments");
  });
});

describe("UserEffectiveRoleAssignments", () => {
  beforeEach(() => grant({ global: true, any: true }));

  it("labels where each assignment comes from", () => {
    vi.mocked(useUserEffectiveRoleAssignments).mockReturnValue({
      rows: [
        {
          id: 1,
          name: "own",
          spec: { ...spec, user_id: "u-1", subject_kind: "User" },
          via_kind: "User",
          via_name: null,
        },
        {
          id: 2,
          name: "from-team",
          spec: { ...spec, subject_kind: "Team", subject_name: "sre" },
          via_kind: "Team",
          via_name: "sre",
        },
        {
          id: 3,
          name: "from-dept",
          spec: { ...spec, subject_kind: "OrgUnit", subject_name: "rnd" },
          via_kind: "OrgUnit",
          via_name: "rnd",
        },
      ],
      isLoading: false,
      denied: false,
      error: null,
    });
    render(
      <UserEffectiveRoleAssignments
        userId="u-1"
        renderTeam={(name) => `team:${name}`}
        renderOrgUnit={(name) => `dept:${name}`}
      />,
    );
    expect(screen.getByTestId("effective-source-1").textContent).toBe(
      "role_assignments.effective.direct",
    );
    expect(screen.getByTestId("effective-source-2").textContent).toBe(
      "team:sre",
    );
    expect(screen.getByTestId("effective-source-3").textContent).toBe(
      "dept:rnd",
    );
  });

  it("hides the section when the server refuses", () => {
    vi.mocked(useUserEffectiveRoleAssignments).mockReturnValue({
      rows: [],
      isLoading: false,
      denied: true,
      error: null,
    });
    render(<UserEffectiveRoleAssignments userId="u-1" />);
    expect(screen.queryByTestId("user-effective-roles-card")).toBeNull();
  });
});
