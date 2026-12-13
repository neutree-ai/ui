import { isGlobalWorkspace } from "@/foundation/hooks/use-workspace";

/**
 * A record's (or a route's) workspace as people read it: a record without a
 * workspace is global.
 */
export const workspaceLabel = (
  workspace: string | null | undefined,
  t: (key: string) => string,
): string =>
  !workspace || isGlobalWorkspace(workspace)
    ? t("workspaces.options.global")
    : workspace;
