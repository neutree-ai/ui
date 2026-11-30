import { useCustom, useCustomMutation } from "@refinedev/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { localToday, resolveToday } from "@/domains/billing/lib/billing-date";
import {
  ADD_VERSION_URL,
  billingQueryKey,
  LIST_TARGETS_URL,
  LIST_VERSIONS_URL,
  SET_METERING_URL,
  TODAY_URL,
  targetParams,
  versionsQueryKey,
} from "@/domains/billing/lib/billing-rpc";
import {
  disablePricePayload,
  type PriceFormValues,
  priceVersionPayload,
} from "@/domains/billing/lib/price-form";
import type {
  BillingTarget,
  BillingTargetKey,
  PriceVersion,
} from "@/domains/billing/types";

// refine's custom POST, with its auth check; the pages show errors inline.
const useRpc = () => {
  const { mutateAsync } = useCustomMutation();
  return async <T>(url: string, values: Record<string, unknown>) =>
    (
      await mutateAsync({
        url,
        method: "post",
        values,
        successNotification: false,
        errorNotification: false,
      })
    ).data as T;
};

/** Candidate targets with their switch and the price in force today. */
export const useBillingTargets = (workspace: string, enabled: boolean) => {
  const rpc = useRpc();
  return useQuery({
    queryKey: [...billingQueryKey(workspace), "targets"],
    queryFn: () =>
      rpc<BillingTarget[]>(LIST_TARGETS_URL, { p_workspace: workspace }),
    enabled,
    retry: false,
  });
};

/** A target's versions, newest first. */
export const usePriceVersions = (key: BillingTargetKey, enabled = true) => {
  const rpc = useRpc();
  return useQuery({
    queryKey: versionsQueryKey(key),
    queryFn: () => rpc<PriceVersion[]>(LIST_VERSIONS_URL, targetParams(key)),
    enabled,
    retry: false,
  });
};

/** Writes refresh the list and every history of the workspace. */
export const useBillingWrites = () => {
  const rpc = useRpc();
  const queryClient = useQueryClient();
  const write = async <T>(
    key: BillingTargetKey,
    url: string,
    values: Record<string, unknown>,
  ) => {
    // Reload on failure too: a refused write may still mean the shown state
    // is stale (10351 after someone else turned metering off).
    try {
      return await rpc<T>(url, values);
    } finally {
      await queryClient.invalidateQueries(
        { queryKey: billingQueryKey(key.workspace) },
        { cancelRefetch: true },
      );
    }
  };

  return {
    setMetering: (key: BillingTargetKey, enabled: boolean) =>
      write(key, SET_METERING_URL, {
        ...targetParams(key),
        p_enabled: enabled,
      }),
    addPrice: (key: BillingTargetKey, values: PriceFormValues) =>
      write<PriceVersion>(
        key,
        ADD_VERSION_URL,
        priceVersionPayload(key, values),
      ),
    disablePrice: (key: BillingTargetKey, date: string) =>
      write<PriceVersion>(key, ADD_VERSION_URL, disablePricePayload(key, date)),
  };
};

/**
 * The server's today, which dates are clamped to. The browser's day stands in
 * while it loads or if it fails; the server clamps an earlier date anyway.
 */
export const useBillingToday = (): string => {
  const { data } = useCustom({
    url: TODAY_URL,
    method: "get",
    queryOptions: { retry: false, staleTime: 60_000 },
    successNotification: false,
    errorNotification: false,
  });
  // The RPC answers with a bare date string, read back through `unknown`.
  return resolveToday(data?.data as unknown, localToday());
};

/** A date input that follows today until the user picks a date. */
export const useDefaultDate = (today: string) => {
  const [picked, setPicked] = useState<string | null>(null);
  return [picked ?? today, setPicked] as const;
};
