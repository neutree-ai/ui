import type { AlertReceiverSpec } from "@/domains/alert-receiver/types";

/** The match label that limits a receiver to one workspace's alerts. */
export const WORKSPACE_LABEL = "workspace";

/** `spec.enabled` is stored as true when omitted; only an explicit false is off. */
export const isAlertReceiverEnabled = (
  spec: AlertReceiverSpec | null | undefined,
): boolean => spec?.enabled !== false;

/**
 * The workspace whose alerts the receiver gets, or undefined when it gets the
 * alerts of every workspace and the global ones.
 */
export const alertReceiverWorkspace = (
  spec: AlertReceiverSpec | null | undefined,
): string | undefined => spec?.match_labels?.[WORKSPACE_LABEL] || undefined;

/** The matched workspace as people read it. */
export const alertReceiverWorkspaceText = (
  spec: AlertReceiverSpec | null | undefined,
  t: (key: string) => string,
): string =>
  alertReceiverWorkspace(spec) ?? t("alert_receivers.values.allWorkspaces");

/** The match labels other than the workspace, which has its own field. */
export const otherMatchLabels = (
  labels: Record<string, string> | null | undefined,
): Record<string, string> =>
  Object.fromEntries(
    Object.entries(labels ?? {}).filter(([key]) => key !== WORKSPACE_LABEL),
  );
