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
import { emptyChain, policyCards, policyCount, stages } from "./chain";

export const policiesUrl = "/gateway_policies";
export type RouteTarget = { workspace: string; kind: TargetKind; name: string };
export type PolicyTargetMode = "workspace" | "route";
export type PolicyCreationTarget = { kind: TargetKind; name: string };

export function scopeBadge(scope: PolicyScope, t: TFunction) {
  if (scope.scope_type === "route")
    return {
      label: t(`gateway_policies.kind.${scope.target_kind}`),
      name: scope.target_name,
    };
  return {
    label: t(`gateway_policies.scope.${scope.scope_type}`),
    name: scope.scope_type === "workspace" ? scope.workspace : undefined,
  };
}

export function creationScope(
  workspace: string,
  mode: PolicyTargetMode | undefined,
  target?: PolicyCreationTarget,
): PolicyScope | undefined {
  if (mode === "workspace") return { scope_type: "workspace", workspace };
  if (mode !== "route" || !target) return;
  return {
    scope_type: "route",
    workspace,
    target_kind: target.kind,
    target_name: target.name,
  };
}

export function policyNavigationParams(
  scope: PolicyScope,
): Record<string, string> {
  return scope.scope_type === "route"
    ? {
        route: "1",
        kind: scope.target_kind,
        name: scope.target_name,
      }
    : {};
}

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

export function targetOptions(
  kind: TargetKind,
  rows: { metadata: { name: string } }[],
  counts: Map<string, number>,
  search: string,
) {
  const query = search.trim().toLowerCase();
  return rows
    .flatMap(({ metadata: { name } }) => {
      if (!name.toLowerCase().includes(query)) return [];
      const key = `${kind}/${name}`;
      return [{ key, name, count: counts.get(key) ?? 0 }];
    })
    .sort((a, b) => Number(b.count > 0) - Number(a.count > 0));
}

export function configuredRouteTargets(
  rows: GatewayPolicy[],
  workspace: string,
) {
  const counts = new Map<string, number>();
  const items: {
    kind: TargetKind;
    name: string;
    count: number;
    link: string;
    chain: PolicyChain;
  }[] = [];
  for (const row of rows) {
    if (row.scope_type !== "route" || row.workspace !== workspace) continue;
    const count = policyCount(row.chain);
    if (!count) continue;
    counts.set(`${row.target_kind}/${row.target_name}`, count);
    items.push({
      kind: row.target_kind,
      name: row.target_name,
      count,
      link: policyLink(workspace, row.target_kind, row.target_name),
      chain: row.chain,
    });
  }
  items.sort(
    (left, right) =>
      Number(left.kind === "external-endpoint") -
        Number(right.kind === "external-endpoint") ||
      left.name.localeCompare(right.name),
  );
  return { counts, items };
}

export function endpointPolicyPage(
  items: ReturnType<typeof configuredRouteTargets>["items"],
  filter: string,
  page: number,
  t: TFunction,
) {
  const query = filter.trim().toLowerCase();
  const matches = (text: string) => text.toLowerCase().includes(query);
  const filtered = query
    ? items.filter(
        ({ name, kind, chain }) =>
          matches(name) ||
          matches(kind) ||
          matches(t(`gateway_policies.kind.${kind}`)) ||
          policyCards(chain).some(
            ({ item, typeKey }) =>
              matches(item.id) ||
              matches(typeKey) ||
              matches(policySummary(item, t)),
          ),
      )
    : items;
  const size = 10;
  const total = filtered.length;
  const pages = Math.ceil(total / size);
  const current = Math.max(1, Math.min(page, pages));
  const offset = (current - 1) * size;
  const visible = filtered.slice(offset, offset + size);
  return {
    visible,
    current,
    pages,
    start: total ? offset + 1 : 0,
    end: offset + visible.length,
    total,
  };
}

export function policySummary(
  item: IntentItem,
  t: TFunction,
  options?: { includeType?: boolean },
) {
  const parts: string[] = [];
  if (options?.includeType !== false)
    parts.push(t(`gateway_policies.types.${item.builtin ?? "custom"}`));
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
        prefix:
          characters.slice(0, 96).join("") +
          (characters.length > 96 ? "…" : ""),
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

type ScopeDetailStatus =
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

const scopeOrder: PolicyScope["scope_type"][] = [
  "global",
  "workspace",
  "route",
];

export function effectiveScopeGroups(
  counts: EffectivePolicies["stages"] | undefined,
  chains: Record<PolicyScope["scope_type"], PolicyChain | undefined>,
  details: Record<
    PolicyScope["scope_type"],
    Omit<ScopeDetailInput, "hasExactItems"> & {
      isExact: (stage: Stage, count: number) => boolean;
    }
  >,
) {
  return scopeOrder.flatMap((scope) => {
    const stageEntries = stages.flatMap((stage) => {
      const row = counts?.[stage].find((entry) => entry.scope === scope);
      return row && row.count > 0 ? [{ stage, count: row.count }] : [];
    });
    if (!stageEntries.length) return [];
    const chain = chains[scope];
    const detail = details[scope];
    const exact =
      !!chain &&
      stageEntries.every(({ stage, count }) => detail.isExact(stage, count));
    const status = scopeDetailStatus({ ...detail, hasExactItems: exact });
    return [
      {
        scope,
        status,
        stageEntries,
        cards: status === "ready" && chain ? policyCards(chain) : [],
      },
    ];
  });
}
