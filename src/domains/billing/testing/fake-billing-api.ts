import { vi } from "vitest";
import { targetId } from "@/domains/billing/lib/billing-display";
import {
  ADD_VERSION_URL,
  LIST_TARGETS_URL,
  LIST_VERSIONS_URL,
  SET_METERING_URL,
} from "@/domains/billing/lib/billing-rpc";
import type {
  BillingEndpointType,
  BillingTarget,
  PriceVersion,
} from "@/domains/billing/types";

type Call = { url: string; values: Record<string, unknown> };

/**
 * The billing RPCs behind a `@refinedev/core` mock: tests set the rows and
 * errors, then read `calls`. Metering writes flip the matching target, so a
 * reload shows the new switch state.
 */
export const billingApi = {
  targets: [] as BillingTarget[],
  versions: [] as PriceVersion[],
  today: undefined as string | undefined,
  listError: null as unknown,
  writeError: null as unknown,
  writeErrorFor: null as
    | ((url: string, values: Record<string, unknown>) => unknown)
    | null,
  calls: [] as Call[],
  notify: vi.fn(),
};

export const resetBillingApi = () => {
  billingApi.targets = [];
  billingApi.versions = [];
  billingApi.today = undefined;
  billingApi.listError = null;
  billingApi.writeError = null;
  billingApi.writeErrorFor = null;
  billingApi.calls = [];
  billingApi.notify.mockReset();
};

export const callsTo = (url: string) =>
  billingApi.calls.filter((call) => call.url === url);

const setMetering = (values: Record<string, unknown>) => {
  const id = targetId({
    workspace: String(values.p_workspace),
    endpoint_type: values.p_endpoint_type as BillingEndpointType,
    endpoint_name: String(values.p_endpoint_name),
    model: String(values.p_model),
  });
  const enabled = values.p_enabled === true;
  billingApi.targets = billingApi.targets.map((target) =>
    targetId(target) === id
      ? { ...target, enabled, status: enabled ? "unpriced" : "not_metered" }
      : target,
  );
};

const mutateAsync = async ({ url, values }: Call) => {
  billingApi.calls.push({ url, values });
  if (url === LIST_TARGETS_URL) {
    if (billingApi.listError) throw billingApi.listError;
    return { data: billingApi.targets };
  }
  if (url === LIST_VERSIONS_URL) return { data: billingApi.versions };
  const writeError =
    billingApi.writeErrorFor?.(url, values) ?? billingApi.writeError;
  if (writeError) throw writeError;
  if (url === SET_METERING_URL) setMetering(values);
  return { data: url === ADD_VERSION_URL ? { version: 7 } : {} };
};

/** The `@refinedev/core` hooks the billing page and its parts call. */
export const billingRefineCore = {
  useCustom: () => ({
    data: billingApi.today ? { data: billingApi.today } : undefined,
  }),
  useCustomMutation: () => ({ mutateAsync }),
  useNotification: () => ({ open: billingApi.notify }),
  useParsed: () => ({ params: { workspace: "default" } }),
  useResource: () => ({ identifier: "billing_prices" }),
  useUserFriendlyName: () => (name: string) => name,
};
