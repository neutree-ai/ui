import type { PropsWithChildren } from "react";
import { Loader } from "@/foundation/components/Loader";
import {
  type PermissionScope,
  useScopedPermission,
} from "@/foundation/hooks/use-has-permission";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyState } from "@/foundation/scene/EmptyState";

type GateProps =
  | { permission: string | readonly string[]; scope?: "any" }
  /** `global`: for a page whose API checks exactly a global grant.
   * `workspace`: for workspaced data, in the workspace of the route. */
  | { permission: string; scope: Exclude<PermissionScope, "any"> };

/** Renders its children only for a user holding `permission`, or any one listed. */
export function PermissionGate({
  permission,
  scope,
  children,
}: PropsWithChildren<GateProps>) {
  const { t } = useTranslation();
  const { allowed: held, isLoading } = useScopedPermission(permission, scope);
  const allowed = held === true;

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader className="w-16 text-muted-foreground" />
      </div>
    );
  }

  if (!allowed) {
    return (
      <EmptyState variant="page" data-testid="no-permission">
        {t("common.messages.noPermission")}
      </EmptyState>
    );
  }

  return <>{children}</>;
}
