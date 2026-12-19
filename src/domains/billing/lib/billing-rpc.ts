import type { BillingTargetKey } from "@/domains/billing/types";

export const LIST_TARGETS_URL = "/rpc/list_billing_targets";
export const LIST_VERSIONS_URL = "/rpc/list_price_versions";
export const SET_METERING_URL = "/rpc/set_target_metering";
export const ADD_VERSION_URL = "/rpc/add_price_version";
export const TODAY_URL = "/rpc/billing_today";

/** The RPC arguments that name one target. */
export const targetParams = (key: BillingTargetKey) => ({
  p_workspace: key.workspace,
  p_endpoint_type: key.endpoint_type,
  p_endpoint_name: key.endpoint_name,
  p_model: key.model,
});

/** Prefix of every billing query of a workspace. */
export const billingQueryKey = (workspace: string) => ["billing", workspace];

export const targetsQueryKey = (workspace: string) => [
  ...billingQueryKey(workspace),
  "targets",
];

export const versionsQueryKey = (key: BillingTargetKey) => [
  ...billingQueryKey(key.workspace),
  "versions",
  key.endpoint_type,
  key.endpoint_name,
  key.model,
];
