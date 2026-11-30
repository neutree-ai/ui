import type { TeamApplicationPermissions } from "@/domains/service-account/types";

/**
 * Permissions that manage access. A role holding one may not be in a Team's
 * application permissions; the server refuses it with 10325
 * (api.is_management_role). Keep the two lists the same.
 */
const MANAGEMENT_PERMISSIONS: ReadonlySet<string> = new Set([
  "system:admin",
  "role:create",
  "role:update",
  "role:delete",
  "role_assignment:create",
  "role_assignment:update",
  "role_assignment:delete",
  "user_profile:create",
  "user_profile:update",
  "user_profile:delete",
  "identity_source:create",
  "identity_source:update",
  "identity_source:delete",
  "org_unit:assign-member",
  "team:create",
  "team:update",
  "team:delete",
  "team:assign-member",
  "group_policy:create",
  "group_policy:update",
  "group_policy:delete",
  "service_account:create",
  "service_account:update",
  "service_account:delete",
]);

export const isManagementRole = (permissions: readonly string[] | undefined) =>
  (permissions ?? []).some((permission) =>
    MANAGEMENT_PERMISSIONS.has(permission),
  );

/** The Team has no stored row: the default permissions apply. */
export const usesDefaultPermissions = (
  permissions: TeamApplicationPermissions,
) => permissions.is_default;

/**
 * A Team's application permissions as the card and dialog show them: null
 * workspaces mean every workspace.
 */
export const appPermissionsView = (
  permissions: TeamApplicationPermissions,
) => ({
  roles: permissions.roles,
  allWorkspaces: permissions.workspaces === null,
  workspaces: permissions.workspaces ?? [],
  isDefault: usesDefaultPermissions(permissions),
});

/** The roles and workspaces to save: every workspace is sent as null. */
export const appPermissionsInput = (values: {
  roles: string[];
  allWorkspaces: boolean;
  workspaces: string[];
}) => ({
  roles: values.roles,
  workspaces: values.allWorkspaces ? null : values.workspaces,
});

const sortedNames = (names: string[]) => [...new Set(names)].sort();

/**
 * The roles the dialog offers: readable roles without management permissions,
 * plus those already granted, by name.
 */
export const appPermissionRoleChoices = (
  roles: { metadata: { name: string }; spec?: { permissions?: string[] } }[],
  granted: string[],
) =>
  sortedNames([
    ...roles
      .filter((role) => !isManagementRole(role.spec?.permissions))
      .map((role) => role.metadata.name),
    ...granted,
  ]);

/**
 * The workspaces the dialog offers: readable workspaces not being deleted,
 * plus those already granted, by name.
 */
export const appPermissionWorkspaceChoices = (
  workspaces: {
    metadata: { name: string; deletion_timestamp?: string | null };
  }[],
  granted: string[],
) =>
  sortedNames([
    ...workspaces
      .filter((workspace) => !workspace.metadata.deletion_timestamp)
      .map((workspace) => workspace.metadata.name),
    ...granted,
  ]);
