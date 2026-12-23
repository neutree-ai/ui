import { type HttpError, useCustom, useCustomMutation } from "@refinedev/core";
import { useQueryClient } from "@tanstack/react-query";

import {
  effectiveScopeGroups,
  effectiveScopes,
  findChain,
  policiesUrl,
  type RouteTarget,
  saveRequest,
} from "@/domains/gateway-policy/lib/policies";
import type {
  EffectivePolicies,
  GatewayPolicy,
  PolicyChain,
  PolicyScope,
  Stage,
} from "@/domains/gateway-policy/types";
import {
  useHasGlobalPermission,
  useHasWorkspacePermission,
} from "@/foundation/hooks/use-has-permission";

export function useGatewayPolicies(
  filter: { workspace: string } | PolicyScope | undefined,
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
  const effective = useCustom<EffectivePolicies>({
    url,
    method: "get",
    queryOptions: { queryKey: [policiesUrl, url], retry: false },
    errorNotification: false,
  });
  const { workspace, kind, name } = target;
  const readGlobal = useHasGlobalPermission("gateway_policy:read").allowed;
  const readWorkspace = useHasWorkspacePermission(
    "gateway_policy:read",
    workspace,
  ).allowed;
  const counts = effective.data?.data.stages;
  const active = effectiveScopes(counts);
  const globalScope = { scope_type: "global" } as const;
  const workspaceScope = { scope_type: "workspace", workspace } as const;
  const routeScope = {
    scope_type: "route",
    workspace,
    target_kind: kind,
    target_name: name,
  } as const;
  const global = useGatewayPolicies(
    globalScope,
    readGlobal === true && active.has("global"),
  );
  const local = useGatewayPolicies(
    workspaceScope,
    readWorkspace === true && active.has("workspace"),
  );
  const route = useGatewayPolicies(
    routeScope,
    readWorkspace === true && active.has("route"),
  );
  const chains = {
    global:
      readGlobal === true && global.data && !global.error
        ? findChain(global.data.data, globalScope)
        : undefined,
    workspace:
      readWorkspace === true && local.data && !local.error
        ? findChain(local.data.data, workspaceScope)
        : undefined,
    route:
      readWorkspace === true && route.data && !route.error
        ? findChain(route.data.data, routeScope)
        : undefined,
  };
  const details = {
    global: {
      allowed: readGlobal,
      isLoading: global.isLoading,
      hasData: !!global.data,
      error: global.error,
      isExact: (stage: Stage, count: number) =>
        (chains.global?.[stage] ?? []).length === count,
    },
    workspace: {
      allowed: readWorkspace,
      isLoading: local.isLoading,
      hasData: !!local.data,
      error: local.error,
      isExact: (stage: Stage, count: number) =>
        (chains.workspace?.[stage] ?? []).length === count,
    },
    route: {
      allowed: readWorkspace,
      isLoading: route.isLoading,
      hasData: !!route.data,
      error: route.error,
      isExact: (stage: Stage, count: number) =>
        (chains.route?.[stage] ?? []).length === count,
    },
  };
  const groups = effectiveScopeGroups(counts, chains, details);
  return {
    groups,
    readWorkspace,
    error: effective.error,
    isLoading: effective.isLoading,
    retryScope: (scope: "global" | "workspace" | "route") => {
      if (scope === "global") void global.refetch();
      if (scope === "workspace") void local.refetch();
      if (scope === "route") void route.refetch();
    },
  };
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
