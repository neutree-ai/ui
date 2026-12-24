import type { PropsWithChildren } from "react";
import { Loader } from "@/foundation/components/Loader";
import {
  useHasAnyPermission,
  useHasGlobalPermission,
} from "@/foundation/hooks/use-has-permission";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyState } from "@/foundation/scene/EmptyState";

type GateProps =
  | { permission: string | readonly string[]; global?: false }
  /** Only a global grant counts, for a page whose API checks exactly that. */
  | { permission: string; global: true };

/** Renders its children only for a user holding `permission`, or any one listed. */
export function PermissionGate({
  permission,
  global,
  children,
}: PropsWithChildren<GateProps>) {
  const { t } = useTranslation();
  const inAnyScope = useHasAnyPermission(global ? undefined : permission);
  const globally = useHasGlobalPermission(
    global ? (permission as string) : undefined,
  );
  const { allowed: held, isLoading } = global ? globally : inAnyScope;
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
