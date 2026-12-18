import { useCustom, useCustomMutation } from "@refinedev/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { localToday, resolveToday } from "@/domains/billing/lib/billing-date";
import {
  ADD_VERSION_URL,
  LIST_TARGETS_URL,
  LIST_VERSIONS_URL,
  SET_METERING_URL,
  TODAY_URL,
  targetParams,
  targetsQueryKey,
  versionsQueryKey,
} from "@/domains/billing/lib/billing-rpc";
import {
  type BatchBillingPlan,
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
    queryKey: targetsQueryKey(workspace),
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

/**
 * Writes reload the list, and a new version also reloads that target's
 * history; nothing else of the workspace is refetched.
 */
export const useBillingWrites = () => {
  const rpc = useRpc();
  const queryClient = useQueryClient();
  const write = async <T>(
    url: string,
    values: Record<string, unknown>,
    reload: unknown[][],
  ) => {
    // Reload on failure too: a refused write may still mean the shown state
    // is stale (10351 after someone else turned metering off).
    try {
      return await rpc<T>(url, values);
    } finally {
      await Promise.all(
        reload.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }, { cancelRefetch: true }),
        ),
      );
    }
  };
  const versionReloads = (key: BillingTargetKey) => [
    targetsQueryKey(key.workspace),
    versionsQueryKey(key),
  ];
  const updateBillingBatch = async (
    workspace: string,
    plans: BatchBillingPlan[],
  ) => {
    try {
      return await Promise.all(
        plans.map(async (plan) => {
          let meteringUpdated = false;
          try {
            if (plan.metering !== undefined) {
              await rpc(SET_METERING_URL, {
                ...targetParams(plan.target),
                p_enabled: plan.metering,
              });
              meteringUpdated = true;
            }
            const version = plan.priceVersion
              ? await rpc<PriceVersion>(
                  ADD_VERSION_URL,
                  plan.priceVersion.kind === "activate"
                    ? priceVersionPayload(plan.target, plan.priceVersion.values)
                    : disablePricePayload(
                        plan.target,
                        plan.priceVersion.effectiveFrom,
                      ),
                )
              : null;
            return {
              target: plan.target,
              meteringUpdated,
              version,
            };
          } catch (error) {
            return {
              target: plan.target,
              meteringUpdated,
              version: null,
              error,
              failedStage:
                plan.metering !== undefined && !meteringUpdated
                  ? ("metering" as const)
                  : ("price" as const),
            };
          }
        }),
      );
    } finally {
      await Promise.all(
        [
          targetsQueryKey(workspace),
          ...plans.map((plan) => versionsQueryKey(plan.target)),
        ].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }, { cancelRefetch: true }),
        ),
      );
    }
  };

  return {
    setMetering: (key: BillingTargetKey, enabled: boolean) =>
      write(SET_METERING_URL, { ...targetParams(key), p_enabled: enabled }, [
        targetsQueryKey(key.workspace),
      ]),
    updateBillingBatch,
    addPrice: (key: BillingTargetKey, values: PriceFormValues) =>
      write<PriceVersion>(
        ADD_VERSION_URL,
        priceVersionPayload(key, values),
        versionReloads(key),
      ),
    disablePrice: (key: BillingTargetKey, date: string) =>
      write<PriceVersion>(
        ADD_VERSION_URL,
        disablePricePayload(key, date),
        versionReloads(key),
      ),
  };
};

/**
 * The server's today, which dates are clamped to and cost ranges end on.
 * The browser's day stands in while it loads or if it fails; `isLoading`
 * lets a caller wait for it instead.
 */
export const useServerToday = () => {
  const { data, isLoading } = useCustom({
    url: TODAY_URL,
    method: "get",
    queryOptions: { retry: false, staleTime: 60_000 },
    successNotification: false,
    errorNotification: false,
  });
  // The RPC answers with a bare date string, read back through `unknown`.
  return {
    today: resolveToday(data?.data as unknown, localToday()),
    isLoading,
  };
};

/** The server's today; the browser's day while it loads or if it fails. */
export const useBillingToday = (): string => useServerToday().today;

/** A date input that follows today until the user picks a date. */
export const useDefaultDate = (today: string) => {
  const [picked, setPicked] = useState<string | null>(null);
  return [picked ?? today, setPicked] as const;
};
