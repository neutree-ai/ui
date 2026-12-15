import { type HttpError, useCustom, useCustomMutation } from "@refinedev/core";
import { useQueryClient } from "@tanstack/react-query";
import {
  policiesUrl,
  type RouteTarget,
  saveRequest,
} from "@/domains/gateway-policy/lib/policies";
import type {
  EffectivePolicies,
  GatewayPolicy,
  PolicyChain,
  PolicyScope,
} from "@/domains/gateway-policy/types";

export function useGatewayPolicies(
  filter: { workspace: string } | { scope_type: "global" } | undefined,
  enabled = true,
) {
  const url = filter
    ? `${policiesUrl}?${new URLSearchParams(filter)}`
    : policiesUrl;
  return useCustom<GatewayPolicy[]>({
    url,
    method: "get",
    queryOptions: { queryKey: [policiesUrl, url], enabled, retry: false },
    errorNotification: false,
  });
}

export function useEffectivePolicies(target: RouteTarget) {
  const url = `${policiesUrl}/effective?${new URLSearchParams(target)}`;
  return useCustom<EffectivePolicies>({
    url,
    method: "get",
    queryOptions: { queryKey: [policiesUrl, url], retry: false },
    errorNotification: false,
  });
}

export function useSavePolicies(scope: PolicyScope) {
  const client = useQueryClient();
  const mutation = useCustomMutation<
    GatewayPolicy,
    HttpError,
    ReturnType<typeof saveRequest>["values"]
  >({
    mutationOptions: {
      onSettled: (_, error) => {
        if (!error)
          return client.invalidateQueries({ queryKey: [policiesUrl] });
      },
    },
  });
  return {
    ...mutation,
    save: (chain: PolicyChain, onSaved: () => void) =>
      mutation.mutate(
        {
          ...saveRequest(scope, chain),
          errorNotification: false,
          successNotification: false,
        },
        { onSuccess: onSaved },
      ),
  };
}
