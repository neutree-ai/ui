import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/foundation/lib/utils";
import { UsageScopePanel } from "@/pages/model-usage/components/UsageScopePanel";
import { useScopeCollapsed } from "@/pages/model-usage/lib/use-scope-collapsed";

/** The scope picker beside a page's content; the content alone without scopes. */
export const ScopeLayout = ({
  hasScopes,
  children,
  ...panel
}: {
  hasScopes: boolean;
  children: ReactNode;
} & Omit<
  ComponentProps<typeof UsageScopePanel>,
  "collapsed" | "onToggleCollapsed"
>) => {
  const [collapsed, toggleCollapsed] = useScopeCollapsed();
  if (!hasScopes) return children;
  return (
    <div
      className={cn(
        "grid items-start gap-4",
        collapsed
          ? "lg:grid-cols-[44px_minmax(0,1fr)]"
          : "lg:grid-cols-[240px_minmax(0,1fr)]",
      )}
    >
      <div className="lg:sticky lg:top-4">
        <UsageScopePanel
          {...panel}
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
        />
      </div>
      {children}
    </div>
  );
};
