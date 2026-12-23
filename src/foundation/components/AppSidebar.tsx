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
import { useHasAnyPermission } from "@/foundation/hooks/use-has-permission";
import { ALL_WORKSPACES, useWorkspace } from "@/foundation/hooks/use-workspace";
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

// A resource whose meta names a requiredPermission is listed only for users
// holding it (and not while that is still being checked, to avoid a flash).
function AppSidebarMenuItem(props: AppSidebarMenuItemProps) {
  // Any one listed permission lists the entry, e.g. a Team admin on the organization.
  const requiredPermission = props.item.meta?.requiredPermission as
    | string
    | string[]
    | undefined;
  const { current } = useWorkspace();
  const { allowed } = useHasAnyPermission(
    requiredPermission,
    props.item.meta?.workspaced && current !== ALL_WORKSPACES
      ? current
      : undefined,
  );
  if (!allowed) {
    return null;
  }
  return <AppSidebarMenuLink {...props} currentWorkspace={current} />;
}

function AppSidebarMenuLink({
  item,
  state,
  currentWorkspace,
}: AppSidebarMenuItemProps & { currentWorkspace: string }) {
  const resourceParams = useResourceParams();
  const { resources } = useResource();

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
                return (
                  <SidebarGroup key={key}>
                    <SidebarGroupLabel>
                      {item.meta?.title ?? item.name}
                    </SidebarGroupLabel>
                    <SidebarGroupContent>
                      <SidebarMenu>
                        {item.children
                          .filter((i) => !i.meta?.hide)
                          .map((childItem, key) => {
                            return (
                              <AppSidebarMenuItem
                                key={key}
                                item={childItem}
                                state={state}
                              />
                            );
                          })}
                      </SidebarMenu>
                    </SidebarGroupContent>
                  </SidebarGroup>
                );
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
