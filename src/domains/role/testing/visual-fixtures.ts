import type { Role, RoleSpec } from "@/domains/role/types";
import { fixtureMetadata } from "@/foundation/testing/visual-fixtures";

const role = (id: number, name: string, spec: RoleSpec): Role => ({
  id,
  api_version: "v1",
  kind: "Role",
  metadata: fixtureMetadata(name),
  spec,
});

/**
 * The presets, a custom read-only role and a custom role that manages access:
 * the Team administrator preset is offered to global administrators only, and
 * a role that manages access is never offered as an application permission.
 */
export const roles: Role[] = [
  role(1, "admin", { preset_key: "admin", permissions: ["system:admin"] }),
  role(2, "workspace-user", {
    preset_key: "workspace_user",
    permissions: ["endpoint:read", "model:invoke"],
  }),
  role(3, "team-admin", {
    preset_key: "team-admin",
    permissions: ["team:assign-member", "service_account:create"],
  }),
  role(4, "model-invoker", {
    preset_key: "model-invoker",
    permissions: ["model:invoke"],
  }),
  role(5, "auditor", {
    preset_key: null,
    permissions: ["role_assignment:read", "user_profile:read"],
  }),
  role(6, "access-manager", {
    preset_key: null,
    permissions: ["role_assignment:read", "role_assignment:create"],
  }),
];
