import {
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
import { useResourcePermission } from "@/foundation/scene/resource-nav";
import { Link } from "./Link";

type BreadcrumbProps = RefineBreadcrumbProps & {
  record?: Record<string, any>;
  showCurrent?: boolean;
};

// A page the user may not open stays in the trail as plain text.
const CrumbLink = ({ href, children }: PropsWithChildren<{ href: string }>) => {
  const { resources } = useResource();
  const { resource } = matchResourceFromRoute(href, resources);
  const { allowed } = useResourcePermission(resource);

  return allowed ? (
    <BreadcrumbLink asChild href={href}>
      <Link href={href}>{children}</Link>
    </BreadcrumbLink>
  ) : (
    <span>{children}</span>
  );
};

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
              <CrumbLink href={href}>{label}</CrumbLink>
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
