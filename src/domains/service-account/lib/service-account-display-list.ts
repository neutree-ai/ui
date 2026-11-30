import type { ServiceAccount } from "@/domains/service-account/types";
import { displayName } from "@/foundation/role/display-name";
import { acceptsNewKeys } from "./account-state";

/**
 * An application as its list row and detail header show it: the label name,
 * the description (null when empty), whether it is disabled, and the
 * technical name its test ids carry.
 */
export const serviceAccountView = (account: ServiceAccount) => ({
  name: displayName(account.metadata),
  description: account.spec?.description || null,
  disabled: !acceptsNewKeys(account),
  testId: account.metadata.name,
});
