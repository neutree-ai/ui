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
  targetsQueryKey,
  versionsQueryKey,
} from "@/domains/billing/lib/billing-rpc";
import {
  type BatchBillingFailure,
  type BatchBillingPlan,
  disablePricePayload,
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

type BatchBillingSaved = {
  target: BillingTarget;
  version: PriceVersion | null;
};

/**
 * Runs each target's plan, all targets at once: metering first, since price
 * RPCs need it on, then the price version. A failure stops only that target.
 * Every billing query of the workspace reloads afterwards, failures too: a
 * refused write may still mean the shown state is stale (10351 after someone
 * else turned metering off).
 */
export const useBillingWrites = () => {
  const rpc = useRpc();
  const queryClient = useQueryClient();
  const runPlan = async (
    plan: BatchBillingPlan,
  ): Promise<BatchBillingSaved | BatchBillingFailure> => {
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
      return { target: plan.target, version };
    } catch (error) {
      return { target: plan.target, error, partial: meteringUpdated };
    }
  };
  const updateBillingBatch = async (
    workspace: string,
    plans: BatchBillingPlan[],
  ) => {
    try {
      const results = await Promise.all(plans.map(runPlan));
      return {
        saved: results.filter(
          (result): result is BatchBillingSaved => !("error" in result),
        ),
        failed: results.filter(
          (result): result is BatchBillingFailure => "error" in result,
        ),
      };
    } finally {
      await queryClient.invalidateQueries(
        { queryKey: billingQueryKey(workspace) },
        { cancelRefetch: true },
      );
    }
  };

  return { updateBillingBatch };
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
