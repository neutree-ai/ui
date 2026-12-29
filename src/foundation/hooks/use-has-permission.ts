import { useCustom, useDataProvider, useGetIdentity } from "@refinedev/core";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import {
  ALL_WORKSPACES,
  isValidWorkspace,
  useWorkspace,
  useWorkspaceOptions,
} from "./use-workspace";

type PermissionState = {
  /** Undefined while it is still being checked. */
  allowed: boolean | undefined;
  isLoading: boolean;
};

const asList = (permissions?: string | readonly string[]) =>
  permissions === undefined
    ? []
    : typeof permissions === "string"
      ? [permissions]
      : permissions;

const usePermissionRpc = (
  url: string,
  permission: string | undefined,
  extraPayload: Record<string, unknown> = {},
  enabled = true,
): PermissionState => {
  const { data: identity, isLoading: identityLoading } = useGetIdentity<{
    id?: string;
  }>();
  const userId = identity?.id;

  // The RPC answers with a bare boolean, read back through `unknown`.
  const { data, isLoading, isError } = useCustom({
    url,
    method: "post",
    config: {
      payload: {
        user_uuid: userId,
        required_permission: permission,
        ...extraPayload,
      },
    },
    queryOptions: {
      enabled: enabled && !!permission && !!userId,
      retry: false,
      staleTime: 60_000,
    },
    successNotification: false,
    errorNotification: false,
  });

  if (!enabled) {
    return { allowed: false, isLoading: false };
  }
  if (!permission) {
    return { allowed: true, isLoading: false };
  }
  if (identityLoading || (!!userId && isLoading)) {
    return { allowed: undefined, isLoading: true };
  }
  if (!userId || isError) {
    return { allowed: false, isLoading: false };
  }
  return { allowed: (data?.data as unknown) === true, isLoading: false };
};

/**
 * Whether the signed-in user holds a permission (e.g. "org_unit:read") on any
 * scope: globally or through an OrgUnit-scoped role assignment, as the
 * database's has_permission_in_any_scope decides it. Without a permission to
 * check, everything is allowed.
 *
 * Only for what the UI offers (menus, gates, buttons): a department admin
 * must see the entry even though they hold the permission on a subtree only.
 * The server checks every row regardless.
 */
export const useHasPermission = (permission?: string): PermissionState =>
  usePermissionRpc("/rpc/has_permission_in_any_scope", permission);

/**
 * Like useHasPermission, for any one of several permissions: allowed as soon
 * as one is held. A single permission, or none, behaves as useHasPermission.
 */
export const useHasAnyPermission = (
  permissions?: string | readonly string[],
  workspace?: string,
): PermissionState => {
  const list = asList(permissions);
  const { data: identity, isLoading: identityLoading } = useGetIdentity<{
    id?: string;
  }>();
  const userId = identity?.id;
  const dataProvider = useDataProvider();
  const results = useQueries({
    queries: list.map((permission) => ({
      queryKey: workspace
        ? ["has_permission", userId, permission, workspace]
        : ["has_permission_in_any_scope", userId, permission],
      queryFn: async () => {
        // biome-ignore lint/style/noNonNullAssertion: the data provider defines custom
        const { data } = await dataProvider().custom!({
          url: workspace
            ? "/rpc/has_permission"
            : "/rpc/has_permission_in_any_scope",
          method: "post",
          payload: {
            user_uuid: userId,
            required_permission: permission,
            ...(workspace && { workspace }),
          },
        });
        return (data as unknown) === true;
      },
      enabled: !!userId,
      retry: false,
      staleTime: 60_000,
    })),
  });

  if (!list.length) return { allowed: true, isLoading: false };
  if (results.some((result) => result.data === true)) {
    return { allowed: true, isLoading: false };
  }
  if (identityLoading || (!!userId && results.some((r) => r.isLoading))) {
    return { allowed: undefined, isLoading: true };
  }
  return { allowed: false, isLoading: false };
};

/**
 * Like useHasPermission, but only a global grant counts (has_permission with
 * no workspace). For data whose RLS checks exactly that, such as teams: a
 * subtree grant would show the entry with nothing readable behind it.
 */
export const useHasGlobalPermission = (permission?: string): PermissionState =>
  usePermissionRpc("/rpc/has_permission", permission, { workspace: null });

/**
 * Whether the signed-in user holds a permission in one workspace, as the
 * workspace-scoped API routes check it (has_permission with that workspace).
 * When not `enabled`, nothing is asked and it reports not allowed.
 */
export const useHasWorkspacePermission = (
  permission: string,
  workspace: string,
  { enabled = true }: { enabled?: boolean } = {},
): PermissionState =>
  usePermissionRpc("/rpc/has_permission", permission, { workspace }, enabled);

/**
 * Whether the signed-in user holds a permission on one Team, through a global
 * or a Team-scoped role assignment (has_permission_on_team). Undefined teamId
 * skips the check and reports not allowed.
 */
export const useHasTeamPermission = (
  permission: string,
  teamId: number | undefined,
): PermissionState => {
  const state = usePermissionRpc(
    "/rpc/has_permission_on_team",
    teamId === undefined ? undefined : permission,
    { team_id: teamId },
  );
  return teamId === undefined ? { allowed: false, isLoading: false } : state;
};

/**
 * Whether the signed-in user holds a permission on one OrgUnit, through a
 * global assignment or one on the OrgUnit or an ancestor
 * (has_permission_on_org_unit). Undefined orgUnitId skips the check and
 * reports not allowed.
 */
export const useHasOrgUnitPermission = (
  permission: string,
  orgUnitId: number | undefined,
): PermissionState => {
  const state = usePermissionRpc(
    "/rpc/has_permission_on_org_unit",
    orgUnitId === undefined ? undefined : permission,
    { org_unit_id: orgUnitId },
  );
  return orgUnitId === undefined ? { allowed: false, isLoading: false } : state;
};

// Workspaces asked at once in the all-workspaces view.
const WORKSPACE_CHECKS_IN_FLIGHT = 4;

// Whether `check` holds for any name. Starts no new check after the first yes.
const holdsForAny = async (
  names: readonly string[],
  check: (name: string) => Promise<boolean>,
) => {
  let next = 0;
  let found = false;
  const worker = async () => {
    while (!found && next < names.length) {
      if (await check(names[next++])) found = true;
    }
  };
  const workers = Math.min(WORKSPACE_CHECKS_IN_FLIGHT, names.length);
  await Promise.all(Array.from({ length: workers }, worker));
  return found;
};

/**
 * For data kept per workspace, which has_permission checks with the row's
 * workspace: whether the user may read it in the current workspace view. A
 * global grant counts everywhere and is asked first, so it costs one request
 * and survives a workspace switch. Then, with a workspace selected, a grant in
 * it counts; in the all-workspaces view, a grant in any workspace on the
 * picker's first page.
 */
export const useHasWorkspacedPermission = (
  permissions?: string | readonly string[],
): PermissionState => {
  const list = asList(permissions);
  const { data: identity, isLoading: identityLoading } = useGetIdentity<{
    id?: string;
  }>();
  const userId = identity?.id;
  const dataProvider = useDataProvider();
  const queryClient = useQueryClient();
  const { current } = useWorkspace();
  const selected = isValidWorkspace(current) ? current : undefined;
  const { workspaces, isLoading: listing } = useWorkspaceOptions();
  const names = workspaces.map((workspace) => workspace.metadata.name);

  const check = (permission: string, workspace: string | null) => ({
    queryKey: ["has_permission", userId, permission, workspace],
    queryFn: async () => {
      // biome-ignore lint/style/noNonNullAssertion: the data provider defines custom
      const { data } = await dataProvider().custom!({
        url: "/rpc/has_permission",
        method: "post",
        payload: {
          user_uuid: userId,
          required_permission: permission,
          workspace,
        },
      });
      return (data as unknown) === true;
    },
    retry: false,
    staleTime: 60_000,
  });
  const holds = (permission: string, workspace: string) =>
    queryClient.fetchQuery(check(permission, workspace));

  const globally = useQueries({
    queries: list.map((permission) => ({
      ...check(permission, null),
      enabled: !!userId,
    })),
  });
  const inWorkspaces = useQueries({
    queries: list.map((permission, i) => ({
      queryKey: [
        "has_permission_in_workspaces",
        userId,
        permission,
        selected ?? ALL_WORKSPACES,
      ],
      queryFn: () =>
        selected
          ? holds(permission, selected)
          : holdsForAny(names, (name) => holds(permission, name)),
      enabled:
        !!userId && globally[i].data === false && (!!selected || !listing),
      retry: false,
      staleTime: 60_000,
    })),
  });

  // Per permission: true, false, or undefined while pending.
  const answers = list.map((_, i) => {
    const global = globally[i];
    const elsewhere = inWorkspaces[i];
    if (global.data === true) return true;
    if (global.data !== false) return global.isLoading ? undefined : false;
    if (elsewhere.data === true) return true;
    return elsewhere.isLoading ? undefined : false;
  });
  if (!list.length || answers.includes(true)) {
    return { allowed: true, isLoading: false };
  }
  if (identityLoading || (!!userId && answers.includes(undefined))) {
    return { allowed: undefined, isLoading: true };
  }
  return { allowed: false, isLoading: false };
};

/**
 * Where a permission must be held: in any scope (the default), globally, or
 * for workspaced data in the current workspace view. A global scope takes one
 * permission.
 */
export type PermissionScope = "any" | "global" | "workspace";

/** The check of a menu entry, route gate or button by its scope. */
export const useScopedPermission = (
  permission: string | readonly string[] | undefined,
  scope: PermissionScope = "any",
): PermissionState => {
  const inAnyScope = useHasAnyPermission(
    scope === "any" ? permission : undefined,
  );
  const globally = useHasGlobalPermission(
    scope === "global" ? (permission as string) : undefined,
  );
  const workspaced = useHasWorkspacedPermission(
    scope === "workspace" ? permission : undefined,
  );
  return scope === "global"
    ? globally
    : scope === "workspace"
      ? workspaced
      : inAnyScope;
};
