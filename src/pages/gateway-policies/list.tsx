import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PolicyChainEditor } from "@/domains/gateway-policy/components/PolicyChainEditor";
import { PolicyCreationSheet } from "@/domains/gateway-policy/components/PolicyCreationSheet";
import { useGatewayPolicies } from "@/domains/gateway-policy/hooks/use-gateway-policies";
import {
  type ParentChain,
  policyCards,
  policyCount,
} from "@/domains/gateway-policy/lib/chain";
import {
  configuredRouteTargets,
  endpointPolicyPage,
  findChain,
  policyError,
  policyLink,
  policyNavigationParams,
  policySummary,
  scopeCountLabel,
  scopeDetailStatus,
  selectedScope,
} from "@/domains/gateway-policy/lib/policies";
import { Loader } from "@/foundation/components/Loader";
import {
  useHasGlobalPermission,
  useHasWorkspacePermission,
} from "@/foundation/hooks/use-has-permission";
import { ALL_WORKSPACES } from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { EmptyState } from "@/foundation/scene/EmptyState";
import { ListPage } from "@/foundation/scene/ListPage";
import { PermissionGate } from "@/foundation/scene/PermissionGate";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";

const globalScope = { scope_type: "global" } as const;

function GlobalPolicies({
  back,
  onOrdering,
}: {
  back?: ReactNode;
  onOrdering: (active: boolean) => void;
}) {
  const { t } = useTranslation();
  const setOrdering = (active: boolean) => onOrdering(active);
  const { allowed: read } = useHasGlobalPermission("gateway_policy:read");
  const { allowed: write } = useHasGlobalPermission("gateway_policy:write");
  const { data, error, isLoading } = useGatewayPolicies(
    globalScope,
    read === true,
  );
  if (read === undefined || (read === true && isLoading && !data))
    return <Loader className="size-5" />;
  if (read === false)
    return (
      <>
        {back}
        <EmptyState variant="page">
          {t("gateway_policies.pickWorkspace")}
        </EmptyState>
      </>
    );
  if (error) return <p role="alert">{policyError(error, t)}</p>;
  if (!data) return <Loader className="size-5" />;
  return (
    <PolicyChainEditor
      title={
        back ? (
          <div className="flex min-w-0 items-center gap-2">
            {back}
            <h2 className="font-semibold">{t("gateway_policies.global")}</h2>
          </div>
        ) : (
          t("gateway_policies.global")
        )
      }
      scope={globalScope}
      chain={findChain(data.data, globalScope)}
      editable={!!write}
      onOrdering={setOrdering}
    />
  );
}

function EndpointPolicyOverview({
  items,
  editable,
  onAdd,
}: {
  items: ReturnType<typeof configuredRouteTargets>["items"];
  editable: boolean;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const { visible, current, pages, start, end, total } = endpointPolicyPage(
    items,
    filter,
    page,
    t,
  );
  if (page !== current) setPage(current);
  return (
    <section className="space-y-3 rounded-md border bg-muted/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="mr-auto font-semibold">
          {t("gateway_policies.configuredEndpoints")}
        </h2>
        {items.length > 0 && (
          <Input
            className="max-w-xs"
            type="search"
            aria-label={t("gateway_policies.searchOverview")}
            placeholder={t("gateway_policies.searchOverview")}
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(1);
            }}
          />
        )}
        {editable && (
          <Button size="sm" onClick={onAdd}>
            + {t("gateway_policies.add")}
          </Button>
        )}
      </div>
      {visible.length ? (
        <div className="grid gap-3">
          {visible.map(({ kind, name, chain, link }) => {
            const cards = policyCards(chain);
            return (
              <article
                key={`${kind}/${name}`}
                className="rounded-md border bg-background p-3"
              >
                <Link
                  className="flex items-center gap-2 font-medium text-primary hover:underline"
                  to={link}
                >
                  <Badge variant="outline">
                    {t(`gateway_policies.kind.${kind}`)}
                  </Badge>
                  <span className="break-all">{name}</span>
                </Link>
                <div className="mt-2 grid gap-1.5 text-sm">
                  {cards.map((card) => (
                    <div
                      key={card.key}
                      className="flex flex-wrap items-baseline gap-2"
                    >
                      <Badge variant={card.isBuiltin ? "default" : "outline"}>
                        {t(`gateway_policies.types.${card.typeKey}`)}
                      </Badge>
                      <strong>{card.item.id}</strong>
                      {policySummary(card.item, t, { includeType: false }) && (
                        <span className="text-muted-foreground">
                          {policySummary(card.item, t, { includeType: false })}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {items.length
            ? t("gateway_policies.noTargets")
            : t("gateway_policies.empty")}
        </p>
      )}
      {pages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {start}–{end} / {total}
          </span>
          <Button
            size="icon"
            variant="outline"
            aria-label={t("table.pagination.goToPreviousPage")}
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            size="icon"
            variant="outline"
            aria-label={t("table.pagination.goToNextPage")}
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      )}
    </section>
  );
}

function WorkspacePolicies({
  workspace,
  back,
  onOrdering,
}: {
  workspace: string;
  back?: ReactNode;
  onOrdering: (active: boolean) => void;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const [ordering, setLocalOrdering] = useState(false);
  const setOrdering = (active: boolean) => {
    setLocalOrdering(active);
    onOrdering(active);
  };
  const { allowed: writeGlobal } = useHasGlobalPermission(
    "gateway_policy:write",
  );
  const [params, setParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(false);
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
  const parents: ParentChain[] = [];
  if (globalStatus === "ready" && globalChain)
    parents.push({
      scope: "global",
      chain: globalChain,
    });
  if (route && workspaceStatus === "ready" && workspaceChain)
    parents.push({
      scope: "workspace",
      chain: workspaceChain,
    });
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {back}
          <SegmentedControl
            ariaLabel={t("gateway_policies.scopeLabel")}
            value={route ? "route" : "workspace"}
            items={[
              {
                value: "workspace",
                label: t("gateway_policies.workspace"),
                disabled: ordering,
              },
              {
                value: "route",
                label: (
                  <>
                    {t("gateway_policies.routes")}
                    {configuredRoutes.items.length > 0 &&
                      ` (${configuredRoutes.items.length})`}
                  </>
                ),
                disabled: ordering,
              },
            ]}
            onValueChange={(value) =>
              setParams(value === "route" ? { route: "1" } : {})
            }
          />
        </div>
        {readGlobal && !ordering && (
          <Link
            className="text-sm font-medium text-primary hover:underline"
            to={policyLink(ALL_WORKSPACES)}
            state={{
              back: {
                to: `${location.pathname}${location.search}`,
                label: workspace,
              },
            }}
          >
            {t(
              writeGlobal
                ? "gateway_policies.manageGlobal"
                : "gateway_policies.viewGlobal",
            )}{" "}
            →
          </Link>
        )}
      </div>
      <div className="space-y-1 rounded-md bg-muted/40 px-3 py-2 text-sm">
        <p className="font-medium">{orderTitle}</p>
        <p className="text-xs text-muted-foreground">
          {t("gateway_policies.executionOrderHint")}
        </p>
        {readGlobal === false ? (
          <p>{t("gateway_policies.restricted")}</p>
        ) : inherited.error ? (
          <p role="alert">
            {t("gateway_policies.global")} · {policyError(inherited.error, t)}
          </p>
        ) : null}
      </div>
      {error ? (
        <p role="alert">{policyError(error, t)}</p>
      ) : !data ? (
        <Loader className="size-5" />
      ) : scope ? (
        <PolicyChainEditor
          key={policyLink(workspace, target?.kind, target?.name)}
          onOrdering={setOrdering}
          parents={parents}
          scope={scope}
          chain={findChain(data.data, scope)}
          editable={!!write}
          onAdd={write && !target ? () => setCreateOpen(true) : undefined}
          title={
            target ? (
              <div className="flex min-w-0 items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-8 shrink-0"
                  disabled={ordering}
                  aria-label={t("gateway_policies.backToEndpoints")}
                  onClick={() => setParams({ route: "1" })}
                >
                  <ArrowLeft />
                </Button>
                {ordering ? (
                  <span className="text-sm font-medium">
                    {t("gateway_policies.routes")}
                  </span>
                ) : (
                  <Link
                    className="text-sm font-medium text-primary hover:underline"
                    to={`${policyLink(workspace)}?route=1`}
                  >
                    {t("gateway_policies.routes")}
                  </Link>
                )}
                <span aria-hidden>/</span>
                <Badge variant="secondary">{routeTargetLabel}</Badge>
                <h2 className="truncate font-semibold">{target.name}</h2>
              </div>
            ) : (
              t("gateway_policies.workspaceChain", { workspace })
            )
          }
        />
      ) : (
        <EndpointPolicyOverview
          items={configuredRoutes.items}
          editable={!!write}
          onAdd={() => setCreateOpen(true)}
        />
      )}
      {createOpen && data && (
        <PolicyCreationSheet
          workspace={workspace}
          rows={data.data}
          onClose={() => setCreateOpen(false)}
          onSaved={(savedScope) => {
            setCreateOpen(false);
            setParams(policyNavigationParams(savedScope));
          }}
        />
      )}
    </>
  );
}

export default function GatewayPoliciesList() {
  const { workspace } = useParams();
  const location = useLocation();
  const [ordering, setOrdering] = useState(false);
  if (!workspace) return null;
  const all = workspace === ALL_WORKSPACES;
  const back = (
    location.state as {
      back?: { to: string; label: string };
    } | null
  )?.back;
  const backButton = back && !ordering && (
    <Button variant="outline" size="sm" asChild>
      <Link to={back.to}>
        <ArrowLeft />
        {back.label}
      </Link>
    </Button>
  );
  return (
    <PermissionGate permission="gateway_policy:read" scope="workspace">
      <ListPage canCreate={false} className="space-y-5 overflow-y-auto pb-6">
        {all ? (
          <GlobalPolicies back={backButton} onOrdering={setOrdering} />
        ) : (
          <WorkspacePolicies
            key={workspace}
            workspace={workspace}
            back={backButton}
            onOrdering={setOrdering}
          />
        )}
      </ListPage>
    </PermissionGate>
  );
}
