import { useList } from "@refinedev/core";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { OverridesTable } from "@/domains/gateway-policy/components/OverridesTable";
import { PolicyChainEditor } from "@/domains/gateway-policy/components/PolicyChainEditor";
import { useGatewayPolicies } from "@/domains/gateway-policy/hooks/use-gateway-policies";
import { policyCards, policyCount } from "@/domains/gateway-policy/lib/chain";
import {
  configuredRouteTargets,
  findChain,
  policyError,
  policyLink,
  policySummary,
  scopeCountLabel,
  scopeDetailStatus,
  selectedScope,
} from "@/domains/gateway-policy/lib/policies";
import type { PolicyChain, TargetKind } from "@/domains/gateway-policy/types";
import { Loader } from "@/foundation/components/Loader";
import {
  useHasGlobalPermission,
  useHasWorkspacePermission,
} from "@/foundation/hooks/use-has-permission";
import { ALL_WORKSPACES } from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { Disclosure } from "@/foundation/scene/Disclosure";
import { ListPage } from "@/foundation/scene/ListPage";
import { PermissionGate } from "@/foundation/scene/PermissionGate";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";

const globalScope = { scope_type: "global" } as const;

function GlobalPolicies() {
  const { t } = useTranslation();
  const { allowed: read } = useHasGlobalPermission("gateway_policy:read");
  const { allowed: write } = useHasGlobalPermission("gateway_policy:write");
  const { data, error } = useGatewayPolicies(undefined);
  if (error) return <p role="alert">{policyError(error, t)}</p>;
  if (!data || read === undefined) return <Loader className="size-5" />;
  return (
    <>
      {read ? (
        <PolicyChainEditor
          title={t("gateway_policies.global")}
          scope={globalScope}
          chain={findChain(data.data, globalScope)}
          editable={!!write}
        />
      ) : (
        <p>{t("gateway_policies.restricted")}</p>
      )}
      <OverridesTable rows={data.data} />
    </>
  );
}

function ScopePolicyPreview({ chain }: { chain: PolicyChain }) {
  const { t } = useTranslation();
  const cards = policyCards(chain);
  if (!cards.length) {
    return (
      <p className="text-sm text-muted-foreground">
        {t("gateway_policies.empty")}
      </p>
    );
  }
  return (
    <ul className="space-y-1.5 text-sm">
      {cards.map((card) => {
        const summary = policySummary(card.item, t, { includeType: false });
        const timingLabel = card.direction
          ? t(`gateway_policies.options.${card.direction}`)
          : t(`gateway_policies.stages.${card.stage}`);
        return (
          <li
            key={card.key}
            className="flex flex-wrap items-center gap-x-2 gap-y-1"
          >
            <Badge variant={card.isBuiltin ? "default" : "outline"}>
              {t(`gateway_policies.types.${card.typeKey}`)}
            </Badge>
            <span className="break-all font-medium">{card.item.id}</span>
            <Badge variant="secondary">{timingLabel}</Badge>
            {summary && (
              <span className="text-muted-foreground">{summary}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function TargetSelect({
  workspace,
  target,
  counts,
}: {
  workspace: string;
  target?: { kind: TargetKind; name: string };
  counts: Map<string, number>;
}) {
  const { t } = useTranslation();
  const [, setParams] = useSearchParams();
  const options = {
    meta: { workspaced: true, workspace, select: "metadata" },
    pagination: { mode: "off" as const },
    filters: [
      {
        field: "metadata->>deletion_timestamp",
        operator: "null" as const,
        value: null,
      },
    ],
    sorters: [{ field: "metadata->>name", order: "asc" as const }],
  };
  const endpoints = useList<{ metadata: { name: string } }>({
    ...options,
    resource: "endpoints",
  });
  const external = useList<{ metadata: { name: string } }>({
    ...options,
    resource: "external_endpoints",
  });
  const renderGroup = (
    kind: TargetKind,
    rows?: { metadata: { name: string } }[],
  ) => {
    if (!rows?.length) return null;
    const sorted = rows.slice().sort((a, b) => {
      const aHas = (counts.get(`${kind}/${a.metadata.name}`) ?? 0) > 0 ? 1 : 0;
      const bHas = (counts.get(`${kind}/${b.metadata.name}`) ?? 0) > 0 ? 1 : 0;
      return bHas - aHas;
    });
    return (
      <SelectGroup>
        <SelectLabel>{t(`gateway_policies.kind.${kind}`)}</SelectLabel>
        {sorted.map(({ metadata: { name } }) => {
          const count = counts.get(`${kind}/${name}`) ?? 0;
          return (
            <SelectItem
              key={`${kind}/${name}`}
              value={new URLSearchParams({ kind, name }).toString()}
            >
              {name}
              {count > 0
                ? ` (${t("gateway_policies.policyCount", { count })})`
                : ""}
            </SelectItem>
          );
        })}
      </SelectGroup>
    );
  };
  return (
    <Select
      value={target ? new URLSearchParams(target).toString() : ""}
      onValueChange={(value) => setParams(value)}
    >
      <SelectTrigger
        aria-label={t("gateway_policies.target")}
        className="max-w-sm"
      >
        <SelectValue placeholder={t("gateway_policies.pick")}>
          {target &&
            `${t(`gateway_policies.kind.${target.kind}`)} / ${target.name}`}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {renderGroup("endpoint", endpoints.data?.data)}
        {renderGroup("external-endpoint", external.data?.data)}
        {endpoints.isLoading || external.isLoading ? (
          <Loader className="size-4" />
        ) : (
          !endpoints.data?.data.length &&
          !external.data?.data.length && (
            <p className="p-2 text-sm">{t("gateway_policies.noTargets")}</p>
          )
        )}
      </SelectContent>
    </Select>
  );
}

function WorkspacePolicies({ workspace }: { workspace: string }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { allowed: write } = useHasWorkspacePermission(
    "gateway_policy:write",
    workspace,
  );
  const { allowed: readGlobal } = useHasGlobalPermission("gateway_policy:read");
  const { allowed: readWorkspace } = useHasWorkspacePermission(
    "gateway_policy:read",
    workspace,
  );
  const inherited = useGatewayPolicies(globalScope, readGlobal === true);
  const {
    data,
    error,
    isLoading: dataLoading,
  } = useGatewayPolicies({ workspace }, readWorkspace === true);
  const { scope, route, target } = selectedScope(workspace, params);
  const globalChain = inherited.data
    ? findChain(inherited.data.data, globalScope)
    : undefined;
  const workspaceChain = data
    ? findChain(data.data, { scope_type: "workspace", workspace })
    : undefined;
  const activeChain = data && scope ? findChain(data.data, scope) : undefined;
  const globalStatus = scopeDetailStatus({
    allowed: readGlobal,
    isLoading: inherited.isLoading,
    hasData: !!inherited.data,
    hasExactItems: !!globalChain && !inherited.error,
    error: inherited.error,
  });
  const workspaceStatus = scopeDetailStatus({
    allowed: readWorkspace,
    isLoading: dataLoading,
    hasData: !!data,
    hasExactItems: !!workspaceChain && !error,
    error,
  });
  const routeStatus = scopeDetailStatus({
    allowed: readWorkspace,
    isLoading: dataLoading,
    hasData: !!data,
    hasExactItems: !!activeChain && !error,
    error,
  });
  const globalLabel = scopeCountLabel(
    globalStatus,
    globalChain ? policyCount(globalChain) : undefined,
    t,
  );
  const workspaceLabel = scopeCountLabel(
    workspaceStatus,
    workspaceChain ? policyCount(workspaceChain) : undefined,
    t,
  );
  const routeLabel = scopeCountLabel(
    routeStatus,
    activeChain ? policyCount(activeChain) : undefined,
    t,
  );
  const routeTargetLabel = target
    ? t(`gateway_policies.kind.${target.kind}`)
    : t("gateway_policies.kind.endpoint");
  const configuredRoutes = configuredRouteTargets(data?.data ?? [], workspace);
  const orderTitle =
    scope?.scope_type === "route"
      ? t("gateway_policies.executionOrderRoute", {
          global: globalLabel,
          workspace: workspaceLabel,
          route: routeLabel,
          target: routeTargetLabel,
        })
      : route
        ? t("gateway_policies.executionOrderRouteUnselected", {
            global: globalLabel,
            workspace: workspaceLabel,
          })
        : t("gateway_policies.executionOrderWorkspace", {
            global: globalLabel,
            workspace: workspaceLabel,
          });
  return (
    <>
      <Disclosure
        title={orderTitle}
        summary={t("gateway_policies.executionOrderHint")}
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex justify-between text-sm font-medium">
              {t("gateway_policies.inherited")}
              {readGlobal && (
                <Link
                  className="text-primary hover:underline"
                  to={policyLink(ALL_WORKSPACES)}
                >
                  {t("gateway_policies.view")} →
                </Link>
              )}
            </div>
            {readGlobal === false ? (
              <p className="text-sm text-muted-foreground">
                {t("gateway_policies.restricted")}
              </p>
            ) : inherited.error ? (
              <p role="alert">{policyError(inherited.error, t)}</p>
            ) : globalChain ? (
              <ScopePolicyPreview chain={globalChain} />
            ) : (
              <Loader className="size-4" />
            )}
          </div>
          {route && workspaceChain && (
            <div className="space-y-1.5 border-t pt-3">
              <div className="flex justify-between text-sm font-medium">
                {t("gateway_policies.inheritedWorkspace")}
                <Link
                  className="text-primary hover:underline"
                  to={policyLink(workspace)}
                >
                  {t("gateway_policies.view")} →
                </Link>
              </div>
              <ScopePolicyPreview chain={workspaceChain} />
            </div>
          )}
        </div>
      </Disclosure>
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          ariaLabel={t("gateway_policies.scopeLabel")}
          value={route ? "route" : "workspace"}
          items={[
            { value: "workspace", label: t("gateway_policies.workspace") },
            { value: "route", label: t("gateway_policies.routes") },
          ]}
          onValueChange={(value) =>
            setParams(value === "route" ? { route: "1" } : {})
          }
        />
        {route && (
          <TargetSelect
            workspace={workspace}
            target={target}
            counts={configuredRoutes.counts}
          />
        )}
      </div>
      {error ? (
        <p role="alert">{policyError(error, t)}</p>
      ) : !data ? (
        <Loader className="size-5" />
      ) : scope ? (
        <PolicyChainEditor
          key={policyLink(workspace, target?.kind, target?.name)}
          scope={scope}
          chain={findChain(data.data, scope)}
          editable={!!write}
          title={
            target
              ? `${t(`gateway_policies.kind.${target.kind}`)} / ${target.name}`
              : t("gateway_policies.workspaceChain", { workspace })
          }
        />
      ) : (
        <div className="space-y-3 rounded-md border bg-muted/20 p-5 text-sm">
          <div className="space-y-1">
            <h3 className="font-medium">
              {t("gateway_policies.selectEndpointTitle")}
            </h3>
            <p className="text-muted-foreground">
              {t("gateway_policies.selectEndpointHint")}
            </p>
          </div>
          {configuredRoutes.items.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <p className="text-xs font-medium text-muted-foreground">
                {t("gateway_policies.configuredEndpoints")}
              </p>
              <ul className="space-y-1.5">
                {configuredRoutes.items.map(({ kind, name, count, link }) => (
                  <li key={`${kind}/${name}`}>
                    <Link
                      className="inline-flex items-center gap-2 text-primary hover:underline"
                      to={link}
                    >
                      <span>
                        {t(`gateway_policies.kind.${kind}`)} / {name}
                      </span>
                      <Badge variant="secondary">
                        {t("gateway_policies.policyCount", { count })}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </>
  );
}

export default function GatewayPoliciesList() {
  const { workspace } = useParams();
  if (!workspace) return null;
  const all = workspace === ALL_WORKSPACES;
  return (
    <PermissionGate
      permission="gateway_policy:read"
      workspace={all ? undefined : workspace}
    >
      <ListPage canCreate={false} className="space-y-5 overflow-y-auto pb-6">
        {all ? (
          <GlobalPolicies />
        ) : (
          <WorkspacePolicies key={workspace} workspace={workspace} />
        )}
      </ListPage>
    </PermissionGate>
  );
}
