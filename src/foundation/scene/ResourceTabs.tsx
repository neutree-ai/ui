import {
  type IResourceItem,
  useNavigation,
  useResource,
} from "@refinedev/core";
import { tabsListClassName, tabsTriggerClassName } from "@/components/ui/tabs";
import { Link } from "@/foundation/components/Link";
import { useWorkspace } from "@/foundation/hooks/use-workspace";
import { cn } from "@/foundation/lib/utils";
import {
  childResources,
  useResourcePermission,
} from "@/foundation/scene/resource-nav";

const ResourceTab = ({
  resource,
  href,
  current,
}: {
  resource: IResourceItem;
  href: string;
  current: boolean;
}) => {
  const { allowed } = useResourcePermission(resource);
  if (!allowed) return null;

  return (
    <Link
      href={href}
      className={tabsTriggerClassName}
      data-state={current ? "active" : "inactive"}
      aria-current={current ? "page" : undefined}
    >
      {resource.meta?.label}
    </Link>
  );
};

/**
 * Switches between the list pages that share one menu entry: the entry's own
 * page and the hidden resources under it, each shown to a user who may open it.
 * They are links, not a tab widget: every page keeps its own URL.
 */
export const ResourceTabs = () => {
  const { resource, resources } = useResource();
  const { listUrl } = useNavigation();
  // The global pages have no workspace in their URL to carry over.
  const { current: workspace } = useWorkspace();
  const entry = resource?.meta?.hide ? resource.meta.parent : resource?.name;
  const pages = [
    ...resources.filter(({ name }) => name === entry),
    ...childResources(resources, entry ?? ""),
  ];

  return (
    // Nothing to switch to with a single page left.
    <nav className={cn(tabsListClassName, "mb-3 [&:not(:has(a+a))]:hidden")}>
      {pages.map((page) => (
        <ResourceTab
          key={page.name}
          resource={page}
          href={listUrl(page, { workspace })}
          current={page.name === resource?.name}
        />
      ))}
    </nav>
  );
};
