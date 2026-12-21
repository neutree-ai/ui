import type { TFunction } from "i18next";
import type {
  EffectivePolicies,
  GatewayPolicy,
  IntentItem,
  PolicyChain,
  PolicyScope,
  TargetKind,
} from "@/domains/gateway-policy/types";
import { builtinPayload } from "./builtin";
import { calloutPayload } from "./callout";
import { emptyChain, stages } from "./chain";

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
    })?.chain ?? emptyChain()
  );
}

export function saveRequest(scope: PolicyScope, chain: PolicyChain) {
  return stages.some((stage) => chain[stage].length)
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
  const result = emptyChain();
  for (const stage of stages) {
    result[stage] = chain[stage].map((item) =>
      item.builtin ? builtinPayload(item) : calloutPayload(item),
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
    return items.length
      ? [{ stage, count: items.length, ids: items.map((i) => i.id).join(", ") }]
      : [];
  });
}

export function policySummary(item: IntentItem, t: TFunction) {
  const title = t(`gateway_policies.types.${item.builtin ?? "custom"}`);
  const parts = [title];
  if (item.builtin === "header_modifier")
    parts.push(
      t("gateway_policies.headerCount", { total: item.config.headers.length }),
    );
  if (item.builtin === "content_guardrail") {
    const { keywords, keyword_action, pii_types, pii_action } = item.config;
    if (keywords)
      parts.push(
        t("gateway_policies.keywordSummary", {
          total: keywords.length,
          action: t(`gateway_policies.options.${keyword_action}`),
        }),
      );
    if (pii_types)
      parts.push(
        t("gateway_policies.piiSummary", {
          types: pii_types
            .map((k) => t(`gateway_policies.options.${k}`))
            .join(", "),
          action: t(`gateway_policies.options.${pii_action}`),
        }),
      );
  }
  return parts.join(" · ");
}

export function policyError(
  error: { message: string; code?: string },
  t: TFunction,
) {
  if (!error.code?.startsWith("GATEWAY_POLICY_")) return error.message;
  const label = t(`gateway_policies.api.${error.code}`);
  return error.code === "GATEWAY_POLICY_INVALID_CHAIN" ||
    error.code === "GATEWAY_POLICY_INVALID_BODY"
    ? `${label} ${error.message}`
    : label;
}

export function effectiveScopes(counts?: EffectivePolicies["stages"]) {
  return new Set(
    stages.flatMap((stage) => counts?.[stage].map((row) => row.scope) ?? []),
  );
}

export function effectiveGroups(
  counts: EffectivePolicies["stages"] | undefined,
  chains: Record<PolicyScope["scope_type"], PolicyChain | undefined>,
) {
  return stages.flatMap((stage) => {
    const rows = counts?.[stage].map(({ scope, count }) => {
      const items = chains[scope]?.[stage];
      return {
        scope,
        count,
        items:
          items?.length === count
            ? items.map((item) => ({
                item,
                failMode: item.fail_mode ?? "close",
              }))
            : [],
      };
    });
    return rows?.length ? [{ stage, rows }] : [];
  });
}
