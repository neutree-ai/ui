import type { IResourceItem } from "@refinedev/core";
import {
  type PermissionScope,
  useScopedPermission,
} from "@/foundation/hooks/use-has-permission";

// Any one listed permission is enough, e.g. a Team admin on the organization.
export const requiredPermission = (resource: IResourceItem | undefined) =>
  resource?.meta?.requiredPermission as string | string[] | undefined;

export const permissionScope = (resource: IResourceItem | undefined) =>
  resource?.meta?.permissionScope as PermissionScope | undefined;

/** Whether the user may open a resource's pages, as its meta states it. */
export const useResourcePermission = (resource: IResourceItem | undefined) =>
  useScopedPermission(requiredPermission(resource), permissionScope(resource));

/** The resources whose meta names `parent`: for a menu entry, the hidden pages
 * opened from its page. */
export const childResources = (resources: IResourceItem[], parent: string) =>
  resources.filter((resource) => resource.meta?.parent === parent);
