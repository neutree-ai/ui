import { useMenu, useResource, useResourceParams } from "@refinedev/core";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  type PermissionScope,
  useHasAnyPermission,
  useHasWorkspacedPermission,
  useScopedPermission,
} from "@/foundation/hooks/use-has-permission";
import { useWorkspace } from "@/foundation/hooks/use-workspace";
import {
  buildMenuItemPaths,
  isMenuItemActive,
} from "@/foundation/lib/sidebar-active";

type TreeMenuItem = ReturnType<typeof useMenu>["menuItems"][number];

import React from "react";
import { useLocation } from "react-router";
import { Link } from "./Link";

const GetIcon = (item: TreeMenuItem) => {
  const icon = item.meta?.icon;
  if (React.isValidElement<{ className?: string }>(icon)) {
    return React.cloneElement(icon, {
      className: "size-4",
    });
  }
  return null;
};

type AppSidebarMenuItemProps = {
  item: TreeMenuItem;
  state: "collapsed" | "expanded";
};

// Any one listed permission lists the entry, e.g. a Team admin on the organization.
const requiredPermission = (item: TreeMenuItem) =>
  item.meta?.requiredPermission as string | string[] | undefined;

const permissionScope = (item: TreeMenuItem) =>
  item.meta?.permissionScope as PermissionScope | undefined;

// A resource whose meta names a requiredPermission is listed only for users
// holding it in its `permissionScope` (and not while that is still being
// checked, to avoid a flash).
function AppSidebarMenuItem(props: AppSidebarMenuItemProps) {
  const { allowed } = useScopedPermission(
    requiredPermission(props.item),
    permissionScope(props.item),
  );
  if (!allowed) {
    return null;
  }
  return <AppSidebarMenuLink {...props} />;
}

function AppSidebarMenuLink({ item, state }: AppSidebarMenuItemProps) {
  const resourceParams = useResourceParams();
  const { resources } = useResource();
  const { current: currentWorkspace } = useWorkspace();
  const { pathname } = useLocation();
  const currentPathname = String(pathname);

  // useMenu drops hidden resources, so find the ones opened from this item's
  // page among all resources.
  const children = resources.filter(
    (resource) => resource.meta?.parent === item.name,
  );
  const paths = buildMenuItemPaths(
    { ...item, children },
    currentWorkspace,
    resourceParams.id as string,
  );

  const route = item.route?.replace(":workspace", currentWorkspace);

  const isActive = isMenuItemActive(paths, currentPathname);

  return (
    <SidebarMenuItem className="px-1">
      {state === "collapsed" ? (
        <SidebarMenuButton
          asChild
          isActive={isActive}
          tooltip={
            <span className="flex items-center gap-4">
              {item.label}
              {item.meta?.label && (
                <span className="ml-auto text-muted-foreground">
                  {item.meta?.label}
                </span>
              )}
            </span>
          }
        >
          <Link href={route ?? "/#"} title={item.meta?.title ?? item.name}>
            {GetIcon(item)}
            <span className="sr-only">
              {item.meta?.title ?? item.label} {item.list ? "List" : "Create"}
            </span>
          </Link>
        </SidebarMenuButton>
      ) : (
        <SidebarMenuButton asChild isActive={isActive}>
          <Link href={route ?? "/#"} title={item.meta?.title ?? item.name}>
            {GetIcon(item)}
            <span>{item.meta?.title ?? item.name}</span>
          </Link>
        </SidebarMenuButton>
      )}
    </SidebarMenuItem>
  );
}

// Any one of the entries' permissions, when every entry names one; an entry
// open to everyone keeps its group open too. A workspaced entry is asked as it
// is; a global entry is covered by that check of the same permission.
const groupPermissions = (items: TreeMenuItem[]) => {
  if (items.some((item) => requiredPermission(item) === undefined)) {
    return undefined;
  }
  const permissionsOf = (entries: TreeMenuItem[]) => [
    ...new Set(entries.flatMap((item) => requiredPermission(item) ?? [])),
  ];
  const workspaced = permissionsOf(
    items.filter((item) => permissionScope(item) === "workspace"),
  );
  const inAnyScope = permissionsOf(
    items.filter(
      (item) =>
        permissionScope(item) !== "workspace" &&
        !(
          permissionScope(item) === "global" &&
          workspaced.includes(requiredPermission(item) as string)
        ),
    ),
  );
  return { inAnyScope, workspaced };
};

// Gated by its entries, so its label never stands over an empty list.
function AppSidebarGroup({ item, state }: AppSidebarMenuItemProps) {
  const children = item.children.filter((i) => !i.meta?.hide);
  const gate = groupPermissions(children);
  const inAnyScope = useHasAnyPermission(gate?.inAnyScope);
  const workspaced = useHasWorkspacedPermission(gate?.workspaced);
  const allowed =
    !gate ||
    (gate.inAnyScope.length > 0 && inAnyScope.allowed) ||
    (gate.workspaced.length > 0 && workspaced.allowed);
  if (!allowed) {
    return null;
  }
  return (
    <SidebarGroup>
      <SidebarGroupLabel>{item.meta?.title ?? item.name}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {children.map((childItem, key) => (
            <AppSidebarMenuItem key={key} item={childItem} state={state} />
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

type AppSidebarProps = {
  logo?: {
    collapsed?: React.ReactElement | React.ReactNode;
    default: React.ReactElement | React.ReactNode;
  };
};

export function AppSidebar({ logo }: AppSidebarProps) {
  const { menuItems } = useMenu({
    hideOnMissingParameter: false,
  });

  const { state } = useSidebar();

  return (
    <Sidebar collapsible="icon" variant="floating">
      <SidebarHeader>
        {state === "collapsed" ? logo?.collapsed : logo?.default}
      </SidebarHeader>
      <SidebarContent>
        <SidebarMenu>
          {menuItems
            .filter((i) => !i.meta?.hide)
            .map((item, key) => {
              if (item.children.length) {
                return <AppSidebarGroup key={key} item={item} state={state} />;
              }

              return (
                <SidebarGroup key={key}>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      <AppSidebarMenuItem item={item} state={state} />
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>
              );
            })}
        </SidebarMenu>
      </SidebarContent>
    </Sidebar>
  );
}
