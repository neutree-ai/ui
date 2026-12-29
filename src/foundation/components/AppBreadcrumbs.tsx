import {
  type IResourceItem,
  matchResourceFromRoute,
  useBreadcrumb,
  useRefineContext,
  useResource,
} from "@refinedev/core";
import type { RefineBreadcrumbProps } from "@refinedev/ui-types";
import { HomeIcon } from "lucide-react";
import { type FC, Fragment, type PropsWithChildren } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { useWorkspace } from "@/foundation/hooks/use-workspace";
import { cn } from "@/foundation/lib/utils";
import {
  requiredPermission,
  useResourcePermission,
} from "@/foundation/scene/resource-nav";
import { Link } from "./Link";

type BreadcrumbProps = RefineBreadcrumbProps & {
  record?: Record<string, any>;
  showCurrent?: boolean;
};

type CrumbLinkProps = PropsWithChildren<{ href: string }>;

const CrumbLink = ({ href, children }: CrumbLinkProps) => (
  <BreadcrumbLink asChild href={href}>
    <Link href={href}>{children}</Link>
  </BreadcrumbLink>
);

// A page the user may not open stays in the trail as plain text.
const GatedCrumbLink = ({
  resource,
  ...props
}: CrumbLinkProps & { resource: IResourceItem }) =>
  useResourcePermission(resource).allowed ? (
    <CrumbLink {...props} />
  ) : (
    <span>{props.children}</span>
  );

export const AppBreadcrumbs: FC<BreadcrumbProps> = ({
  showHome = false,
  meta,
  record,
  showCurrent = true,
}) => {
  const { current: workspace } = useWorkspace();
  // A global page under a workspaced parent (Log Forwarding under Access Log)
  // has no workspace in its URL; link the parent to the current one.
  const { breadcrumbs } = useBreadcrumb({
    meta: { workspace, ...meta },
  });

  const { hasDashboard } = useRefineContext();

  const { resources } = useResource();

  const dashboardResource = resources[0];

  const rootRouteResource = matchResourceFromRoute("/", resources);

  const visibleBreadcrumbs = showCurrent
    ? breadcrumbs
    : breadcrumbs.slice(0, -1);

  const BreadCrumbItems = visibleBreadcrumbs.map(
    ({ label: baseLabel, href }, key) => {
      let label = baseLabel;
      const resource = href
        ? matchResourceFromRoute(href, resources).resource
        : undefined;
      if (
        !href &&
        baseLabel.toLowerCase() === "show" &&
        record?.metadata?.name
      ) {
        label = record?.metadata?.name;
      }

      return (
        <Fragment key={key}>
          <BreadcrumbItem>
            {href ? (
              // Most pages need no permission: ask nothing for them.
              resource && requiredPermission(resource) ? (
                <GatedCrumbLink href={href} resource={resource}>
                  {label}
                </GatedCrumbLink>
              ) : (
                <CrumbLink href={href}>{label}</CrumbLink>
              )
            ) : (
              <BreadcrumbPage
                className={cn(key === breadcrumbs.length - 1 && "font-bold")}
              >
                {label}
              </BreadcrumbPage>
            )}
          </BreadcrumbItem>
          {key < visibleBreadcrumbs.length - 1 && <BreadcrumbSeparator />}
        </Fragment>
      );
    },
  );

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {showHome || hasDashboard || rootRouteResource.found ? (
          <>
            <BreadcrumbItem>
              <BreadcrumbLink
                href={dashboardResource.list?.toString()}
                asChild
                title={
                  dashboardResource?.meta?.title ??
                  dashboardResource.name ??
                  "Dashboard"
                }
              >
                <Link
                  href={dashboardResource.list?.toString()}
                  title={
                    dashboardResource?.meta?.title ??
                    dashboardResource.name ??
                    "Dashboard"
                  }
                >
                  {dashboardResource?.meta?.icon ?? (
                    <HomeIcon className="h-4 w-4" />
                  )}
                </Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
          </>
        ) : null}
        {BreadCrumbItems}
      </BreadcrumbList>
    </Breadcrumb>
  );
};
