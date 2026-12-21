import { type HttpError, useCustom, useCustomMutation } from "@refinedev/core";
import { useQueryClient } from "@tanstack/react-query";
import { stages } from "@/domains/gateway-policy/lib/chain";
import {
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
  const readGlobal =
    useHasGlobalPermission("gateway_policy:read").allowed === true;
  const readWorkspace =
    useHasWorkspacePermission("gateway_policy:read", workspace).allowed ===
    true;
  const counts = effective.data?.data.stages;
  const active = (scope: PolicyScope["scope_type"]) =>
    stages.some((stage) => counts?.[stage].some((c) => c.scope === scope));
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
    readGlobal && active("global"),
  );
  const local = useGatewayPolicies(
    workspaceScope,
    readWorkspace && active("workspace"),
  );
  const route = useGatewayPolicies(
    routeScope,
    readWorkspace && active("route"),
  );
  const chains = {
    global:
      readGlobal && global.data && !global.error
        ? findChain(global.data.data, globalScope)
        : undefined,
    workspace:
      readWorkspace && local.data && !local.error
        ? findChain(local.data.data, workspaceScope)
        : undefined,
    route:
      readWorkspace && route.data && !route.error
        ? findChain(route.data.data, routeScope)
        : undefined,
  };
  const groups = stages.flatMap((stage) => {
    const rows = counts?.[stage].map(({ scope, count }) => {
      const items = chains[scope]?.[stage];
      return { scope, count, items: items?.length === count ? items : [] };
    });
    return rows?.length ? [{ stage, rows }] : [];
  });
  return {
    groups,
    readWorkspace,
    error: effective.error,
    isLoading: effective.isLoading,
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
