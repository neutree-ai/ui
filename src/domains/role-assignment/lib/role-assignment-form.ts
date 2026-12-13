import {
  type RoleAssignmentScope,
  scopeFields,
  scopeOf,
} from "@/domains/role-assignment/lib/scope";
import { subjectKindOf } from "@/domains/role-assignment/lib/subject";
import type {
  RoleAssignmentSpec,
  RoleAssignmentSubjectKind,
} from "@/domains/role-assignment/types";

type ScopeSpec = Pick<
  RoleAssignmentSpec,
  "global" | "workspace" | "org_unit" | "team"
>;

// Only a global administrator may grant it; the server refuses anyone else.
const TEAM_ADMIN_PRESET = "team-admin";

/**
 * The scope fields a scope switch writes. team is written only when in play,
 * so servers without the field are not sent it.
 */
export const scopeWrites = (
  scope: RoleAssignmentScope,
  current: ScopeSpec,
): Partial<ScopeSpec> => {
  const { team, ...fields } = scopeFields(scope, current);
  return scope === "team" || current.team !== undefined
    ? { ...fields, team }
    : fields;
};

type RoleChoice = {
  metadata: { name: string };
  spec?: { preset_key?: string | null };
};

const isTeamAdminPreset = (role: RoleChoice) =>
  role.spec?.preset_key === TEAM_ADMIN_PRESET;

/** Whether `name` is a Team administrator role, by its preset. */
export const isTeamAdminRole = (roles: RoleChoice[], name: string) =>
  roles.some((role) => role.metadata.name === name && isTeamAdminPreset(role));

/**
 * The role options by technical name. A caller without a global grant cannot
 * pick the Team administrator preset, except the role the assignment holds.
 */
export const roleOptions = (
  roles: RoleChoice[],
  {
    isGlobalAdmin,
    currentRole,
  }: { isGlobalAdmin: boolean; currentRole: string },
) =>
  roles
    .filter(
      (role) =>
        isGlobalAdmin ||
        !isTeamAdminPreset(role) ||
        role.metadata.name === currentRole,
    )
    .map((role) => ({ label: role.metadata.name, value: role.metadata.name }));

type Text = string | null | undefined;
const isBlank = (value: Text) => (value ?? "").trim() === "";
const GROUP_REQUIRED = {
  team: "role_assignments.validation.teamRequired",
  org_unit: "role_assignments.validation.orgUnitRequired",
};

/** The user picker's error key: a User subject needs a user. */
export const userIdError = (
  spec: Pick<RoleAssignmentSpec, "subject_kind">,
  userId: Text,
) =>
  subjectKindOf(spec) === "User" && !userId
    ? "role_assignments.validation.userRequired"
    : undefined;

/** The group picker's error key: a group subject needs a nonblank name. */
export const subjectNameError = (
  kind: RoleAssignmentSubjectKind,
  name: Text,
) =>
  isBlank(name)
    ? GROUP_REQUIRED[kind === "Team" ? "team" : "org_unit"]
    : undefined;

/** The workspace picker's error key: a workspace scope needs a workspace. */
export const workspaceError = (spec: ScopeSpec, workspace: Text) =>
  scopeOf(spec) === "workspace" && isBlank(workspace)
    ? "role_assignments.validation.workspaceRequired"
    : undefined;

/** The department or Team scope's error key: blank is refused, null passes. */
export const scopeNameError = (scope: "org_unit" | "team", name: Text) =>
  typeof name === "string" && isBlank(name) ? GROUP_REQUIRED[scope] : undefined;
