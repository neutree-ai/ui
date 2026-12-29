import {
  type IResourceItem,
  useMenu,
  useResource,
  useResourceParams,
} from "@refinedev/core";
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
  useHasAnyPermission,
  useHasWorkspacedPermission,
} from "@/foundation/hooks/use-has-permission";
import { useWorkspace } from "@/foundation/hooks/use-workspace";
import {
  buildMenuItemPaths,
  isMenuItemActive,
} from "@/foundation/lib/sidebar-active";
import {
  childResources,
  permissionScope,
  requiredPermission,
  useResourcePermission,
} from "@/foundation/scene/resource-nav";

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

// useMenu drops hidden resources, so an entry's hidden pages come from all
// resources.
function AppSidebarMenuItem(props: AppSidebarMenuItemProps) {
  const { resources } = useResource();
  const children = childResources(resources, props.item.name);
  return (
    <AppSidebarMenuEntry
      {...props}
      childPages={children}
      targets={[props.item, ...children]}
    />
  );
}

type AppSidebarMenuEntryProps = AppSidebarMenuItemProps & {
  childPages: IResourceItem[];
  targets: IResourceItem[];
};

// Opens the first of `targets` the user may open. The next one is asked only
// after a no, so the entry neither shows before an answer nor changes its link
// when a later answer arrives first.
function AppSidebarMenuEntry({
  targets: [target, ...rest],
  ...props
}: AppSidebarMenuEntryProps) {
  const { allowed } = useResourcePermission(target);
  if (allowed) {
    return <AppSidebarMenuLink {...props} list={target.list?.toString()} />;
  }
  return allowed === false && rest.length ? (
    <AppSidebarMenuEntry {...props} targets={rest} />
  ) : null;
}

function AppSidebarMenuLink({
  item,
  state,
  childPages,
  list,
}: Omit<AppSidebarMenuEntryProps, "targets"> & { list?: string }) {
  const resourceParams = useResourceParams();
  const { current: currentWorkspace } = useWorkspace();
  const { pathname } = useLocation();
  const currentPathname = String(pathname);

  const paths = buildMenuItemPaths(
    { ...item, children: childPages },
    currentWorkspace,
    resourceParams.id as string,
  );

  const route = list?.replace(":workspace", currentWorkspace);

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
const groupPermissions = (items: IResourceItem[]) => {
  if (items.some((item) => requiredPermission(item) === undefined)) {
    return undefined;
  }
  const permissionsOf = (entries: IResourceItem[]) => [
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
  const { resources } = useResource();
  const gate = groupPermissions(
    children.flatMap((i) => [i, ...childResources(resources, i.name)]),
  );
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
