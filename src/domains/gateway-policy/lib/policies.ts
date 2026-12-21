import type { TFunction } from "i18next";
import type {
  EffectivePolicies,
  GatewayPolicy,
  IntentItem,
  PolicyChain,
  PolicyScope,
  Stage,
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
  if (item.builtin === "header_modifier") {
    parts.push(
      t("gateway_policies.headerCount", { total: item.config.headers.length }),
    );
    const names = item.config.headers.slice(0, 3).map((header) => header.name);
    if (item.config.headers.length > 3)
      names.push(`+${item.config.headers.length - 3}`);
    parts.push(t("gateway_policies.headerNames", { names: names.join(", ") }));
  }
  if (item.builtin === "system_prompt") {
    const firstLine = item.config.prefix.trim().split(/\r?\n/, 1)[0];
    const characters = Array.from(firstLine);
    parts.push(
      t("gateway_policies.promptPreview", {
        prefix: characters.slice(0, 96).join("") + (characters.length > 96 ? "…" : ""),
      }),
    );
  }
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

export function samePolicyValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (
    typeof left !== "object" ||
    left === null ||
    typeof right !== "object" ||
    right === null
  )
    return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  if (Array.isArray(left) && Array.isArray(right))
    return (
      left.length === right.length &&
      left.every((value, index) => samePolicyValue(value, right[index]))
    );
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord);
  const rightKeys = Object.keys(rightRecord);
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(rightRecord, key) &&
        samePolicyValue(leftRecord[key], rightRecord[key]),
    )
  );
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

export type ScopeDetailStatus =
  | "ready"
  | "loading"
  | "restricted"
  | "error"
  | "unavailable";

type ScopeDetailInput = {
  allowed: boolean | undefined;
  isLoading: boolean;
  hasData: boolean;
  hasExactItems: boolean;
  error: unknown;
};

export function scopeDetailStatus({
  allowed,
  isLoading,
  hasData,
  hasExactItems,
  error,
}: ScopeDetailInput): ScopeDetailStatus {
  if (allowed === false) return "restricted";
  if (allowed === undefined || (isLoading && !hasData)) return "loading";
  if (error) return "error";
  return hasExactItems ? "ready" : "unavailable";
}

export function scopeCountLabel(
  status: ScopeDetailStatus,
  count: number | undefined,
  t: TFunction,
) {
  if (status === "restricted") return t("gateway_policies.restrictedShort");
  if (status === "loading") return t("gateway_policies.loadingShort");
  if (status === "error" || status === "unavailable")
    return t("gateway_policies.detailsUnavailableShort");
  return t("gateway_policies.policyCount", { count: count ?? 0 });
}

export function effectiveGroups(
  counts: EffectivePolicies["stages"] | undefined,
  chains: Record<PolicyScope["scope_type"], PolicyChain | undefined>,
  details: Record<
    PolicyScope["scope_type"],
    Omit<ScopeDetailInput, "hasExactItems"> & { isExact: (stage: Stage, count: number) => boolean }
  >,
) {
  return stages.flatMap((stage) => {
    const rows = counts?.[stage].map(({ scope, count }) => {
      const items = chains[scope]?.[stage];
      const detail = details[scope];
      const exactItems = items?.length === count ? items : undefined;
      return {
        scope,
        count,
        status: scopeDetailStatus({
          ...detail,
          hasExactItems: !!exactItems && detail.isExact(stage, count),
        }),
        items: exactItems && detail.isExact(stage, count)
          ? exactItems.map((item) => ({
              item,
              failMode: item.fail_mode ?? "close",
            }))
          : [],
      };
    });
    return rows?.length ? [{ stage, rows }] : [];
  });
}
