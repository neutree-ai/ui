import type {
  EffectiveRoleAssignment,
  RoleAssignment,
  RoleAssignmentSpec,
} from "@/domains/role-assignment/types";
import {
  fixtureMetadata,
  VISUAL_WORKSPACE,
} from "@/foundation/testing/visual-fixtures";

const teamAssignment = (
  id: number,
  name: string,
  team: string,
  deletionTimestamp: string | null = null,
): RoleAssignment => ({
  id,
  api_version: "v1",
  kind: "RoleAssignment",
  metadata: fixtureMetadata(name, {
    workspace: VISUAL_WORKSPACE,
    deletion_timestamp: deletionTimestamp,
  }),
  spec: {
    user_id: null,
    workspace: VISUAL_WORKSPACE,
    global: false,
    role: "workspace-user",
    subject_kind: "Team",
    subject_name: team,
  },
});

/** The research Team's assignments: one live, one being deleted. */
export const researchAssignments: RoleAssignment[] = [
  teamAssignment(21, "research-workspace-user", "research"),
  teamAssignment(22, "research-old-user", "research", "2026-05-31T12:00:00Z"),
];

// The signed-in administrator of the mock backend, and members of the
// organization fixtures.
const ADMIN_ID = "00000000-0000-4000-8000-000000000001";
const AVERY_ID = "00000000-0000-4000-8000-000000000101";
const BLAKE_ID = "00000000-0000-4000-8000-000000000102";
const CASEY_ID = "00000000-0000-4000-8000-000000000103";

const GLOBAL = { global: true, workspace: null, org_unit: null };
const IN_WORKSPACE = {
  global: false,
  workspace: VISUAL_WORKSPACE,
  org_unit: null,
};
const inSubtree = (orgUnit: string) => ({
  global: false,
  workspace: null,
  org_unit: orgUnit,
});
const inTeam = (team: string) => ({
  global: false,
  workspace: null,
  org_unit: null,
  team,
});
const ofUser = (id: string) => ({
  user_id: id,
  subject_kind: "User" as const,
  subject_name: null,
});
const ofGroup = (kind: "Team" | "OrgUnit", name: string) => ({
  user_id: null,
  subject_kind: kind,
  subject_name: name,
});

const assignment = (
  id: number,
  name: string,
  role: string,
  spec: Omit<RoleAssignmentSpec, "role">,
): RoleAssignment => ({
  id,
  api_version: "v1",
  kind: "RoleAssignment",
  metadata: fixtureMetadata(name),
  spec: { role, ...spec },
});

/** The seeded assignment: the list and show pages offer no edit or delete. */
export const adminGlobalAssignment = assignment(
  1,
  "admin-global-role-assignment",
  "admin",
  { ...GLOBAL, ...ofUser(ADMIN_ID) },
);

/** A global grant to a user. */
const averyGlobalAssignment = assignment(
  2,
  "avery-global-user",
  "workspace-user",
  { ...GLOBAL, ...ofUser(AVERY_ID) },
);

/** A workspace grant to a user, from a row older than subject_kind. */
export const blakeWorkspaceAssignment = assignment(
  3,
  "blake-default-invoker",
  "model-invoker",
  { ...IN_WORKSPACE, user_id: BLAKE_ID },
);

/** A department granted a role on its own subtree. */
export const platformSubtreeAssignment = assignment(
  4,
  "platform-subtree-auditor",
  "auditor",
  { ...inSubtree("eng-platform"), ...ofGroup("OrgUnit", "eng-platform") },
);

/** A user granted a role on another department's subtree. */
const caseySubtreeAssignment = assignment(
  5,
  "casey-research-auditor",
  "auditor",
  { ...inSubtree("eng-research"), ...ofUser(CASEY_ID) },
);

/** The Team administrator preset, granted to a Team on itself. */
export const researchTeamAdminAssignment = assignment(
  6,
  "research-team-admin",
  "team-admin",
  { ...inTeam("research"), ...ofGroup("Team", "research") },
);

/** A synced Team granted a role in a workspace. */
const sreWorkspaceAssignment = assignment(
  7,
  "sre-default-user",
  "workspace-user",
  { ...IN_WORKSPACE, ...ofGroup("Team", "corp-ldap-0a1b2c3d4e5f") },
);

/** A user granted a role on a project Team only. */
const pilotTeamAssignment = assignment(
  8,
  "avery-pilot-invoker",
  "model-invoker",
  { ...inTeam("chatbot-pilot"), ...ofUser(AVERY_ID) },
);

/** Every scope and subject kind, the protected assignment first. */
export const roleAssignments: RoleAssignment[] = [
  adminGlobalAssignment,
  averyGlobalAssignment,
  blakeWorkspaceAssignment,
  platformSubtreeAssignment,
  caseySubtreeAssignment,
  researchTeamAdminAssignment,
  sreWorkspaceAssignment,
  pilotTeamAssignment,
];

const effective = (
  row: RoleAssignment,
  via: Pick<EffectiveRoleAssignment, "via_kind" | "via_name">,
): EffectiveRoleAssignment => ({
  id: row.id,
  name: row.metadata.name,
  spec: row.spec,
  ...via,
});

/** What applies to Avery: own grants, the research Team's and Platform's. */
export const averyEffectiveAssignments: EffectiveRoleAssignment[] = [
  effective(averyGlobalAssignment, { via_kind: "User", via_name: null }),
  effective(pilotTeamAssignment, { via_kind: "User", via_name: null }),
  effective(researchTeamAdminAssignment, {
    via_kind: "Team",
    via_name: "research",
  }),
  effective(researchAssignments[0], { via_kind: "Team", via_name: "research" }),
  effective(platformSubtreeAssignment, {
    via_kind: "OrgUnit",
    via_name: "eng-platform",
  }),
];
