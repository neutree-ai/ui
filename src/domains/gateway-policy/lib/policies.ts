import type {
  EffectivePolicies,
  GatewayPolicy,
  PolicyChain,
  PolicyScope,
  TargetKind,
} from "@/domains/gateway-policy/types";
import { stages } from "./callout";

export const policiesUrl = "/gateway_policies";
export type RouteTarget = { workspace: string; kind: TargetKind; name: string };

export function policyTarget(
  { workspace, name }: { workspace: string | null; name: string },
  kind: TargetKind,
) {
  return workspace && workspace !== "_all_" ? { workspace, kind, name } : null;
}

export function policyLink(
  workspace: string,
  kind?: TargetKind,
  name?: string,
) {
  const path = `/${encodeURIComponent(workspace)}/gateway-policies`;
  return kind && name ? `${path}?${new URLSearchParams({ kind, name })}` : path;
}

export function selectedScope(workspace: string, params: URLSearchParams) {
  const kind = params.get("kind");
  const name = params.get("name");
  if (!kind && !name && !params.has("route"))
    return {
      route: false,
      scope: { scope_type: "workspace", workspace } as const,
    };
  if ((kind === "endpoint" || kind === "external-endpoint") && name)
    return {
      route: true,
      target: { kind, name } as const,
      scope: {
        scope_type: "route",
        workspace,
        target_kind: kind,
        target_name: name,
      } as const,
    };
  return { route: true, scope: null };
}

export function findChain(rows: GatewayPolicy[], scope: PolicyScope) {
  return (
    rows.find((row) => {
      if (row.scope_type === "global") return scope.scope_type === "global";
      if (scope.scope_type === "global" || row.workspace !== scope.workspace)
        return false;
      return row.scope_type === "workspace"
        ? scope.scope_type === "workspace"
        : scope.scope_type === "route" &&
            row.target_kind === scope.target_kind &&
            row.target_name === scope.target_name;
    })?.chain ?? {}
  );
}

export function saveRequest(scope: PolicyScope, chain: PolicyChain) {
  return stages.some((stage) => chain[stage]?.length)
    ? {
        method: "put" as const,
        url: policiesUrl,
        values: { ...scope, chain: prepareChainForSave(chain) },
      }
    : {
        method: "delete" as const,
        url: `${policiesUrl}?${new URLSearchParams(scope)}`,
        values: undefined,
      };
}

function prepareChainForSave(chain: PolicyChain) {
  const result: PolicyChain = {};
  for (const stage of stages) {
    const items = chain[stage];
    if (!items) continue;
    result[stage] = items.map(
      ({ has_credential: _, credential, clear_credential, ...item }) => {
        if (credential) return { ...item, credential };
        return clear_credential ? { ...item, clear_credential } : item;
      },
    );
  }
  return result;
}

export function overrides(rows: GatewayPolicy[], filter: string) {
  const search = filter.trim().toLowerCase();
  return rows.flatMap((row) => {
    if (row.scope_type === "global") return [];
    const target = row.scope_type === "route" ? row.target_name : "";
    const kind = row.scope_type === "route" ? row.target_kind : undefined;
    if (
      ![row.workspace, kind, target].some((v) =>
        v?.toLowerCase().includes(search),
      )
    )
      return [];
    return [
      {
        id: row.id,
        workspace: row.workspace,
        kind,
        target,
        link: policyLink(row.workspace, kind, target),
        chain: row.chain,
      },
    ];
  });
}

export function stageCounts(chain: PolicyChain) {
  return stages.flatMap((stage) => {
    const items = chain[stage];
    return items?.length
      ? [{ stage, count: items.length, ids: items.map((i) => i.id).join(", ") }]
      : [];
  });
}

export function effectiveCounts(policy: EffectivePolicies) {
  return stages.flatMap((stage) =>
    policy.stages[stage].length
      ? [{ stage, counts: policy.stages[stage] }]
      : [],
  );
}
