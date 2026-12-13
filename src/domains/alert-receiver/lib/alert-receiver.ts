import type {
  AlertReceiver,
  AlertReceiverSpec,
} from "@/domains/alert-receiver/types";
import { isGlobalWorkspace } from "@/foundation/hooks/use-workspace";

/** `spec.enabled` is stored as true when omitted; only an explicit false is off. */
export const isAlertReceiverEnabled = (
  spec: AlertReceiverSpec | null | undefined,
): boolean => spec?.enabled !== false;

/** A receiver without a workspace is global: it gets the alerts of every workspace. */
export const isGlobalReceiver = (receiver: Pick<AlertReceiver, "metadata">) =>
  isGlobalWorkspace(receiver.metadata?.workspace);
