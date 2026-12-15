import { useList } from "@refinedev/core";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ChainSummary,
  OverridesTable,
} from "@/domains/gateway-policy/components/OverridesTable";
import { PolicyChainEditor } from "@/domains/gateway-policy/components/PolicyChainEditor";
import { useGatewayPolicies } from "@/domains/gateway-policy/hooks/use-gateway-policies";
import {
  findChain,
  policyLink,
  selectedScope,
} from "@/domains/gateway-policy/lib/policies";
import type { TargetKind } from "@/domains/gateway-policy/types";
import { Loader } from "@/foundation/components/Loader";
import {
  useHasGlobalPermission,
  useHasWorkspacePermission,
} from "@/foundation/hooks/use-has-permission";
import { ALL_WORKSPACES } from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { ListPage } from "@/foundation/scene/ListPage";
import { PermissionGate } from "@/foundation/scene/PermissionGate";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";

const globalScope = { scope_type: "global" } as const;

function GlobalPolicies() {
  const { t } = useTranslation();
  const { allowed: read } = useHasGlobalPermission("gateway_policy:read");
  const { allowed: write } = useHasGlobalPermission("gateway_policy:write");
  const { data, error } = useGatewayPolicies(undefined);
  if (error) return <p role="alert">{error.message}</p>;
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

function TargetSelect({ workspace }: { workspace: string }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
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
  const scope = selectedScope(workspace, params);
  const target = scope?.scope_type === "route" ? scope : null;
  const choices = (kind: TargetKind, rows?: { metadata: { name: string } }[]) =>
    rows?.map(({ metadata: { name } }) => (
      <SelectItem
        key={kind + "/" + name}
        value={new URLSearchParams({ kind, name }).toString()}
      >
        {t(`gateway_policies.kind.${kind}`)} / {name}
      </SelectItem>
    ));
  return (
    <Select
      value={
        target
          ? new URLSearchParams({
              kind: target.target_kind,
              name: target.target_name,
            }).toString()
          : ""
      }
      onValueChange={(value) => setParams(value)}
    >
      <SelectTrigger
        aria-label={t("gateway_policies.target")}
        className="max-w-sm"
      >
        <SelectValue placeholder={t("gateway_policies.pick")}>
          {target &&
            t(`gateway_policies.kind.${target.target_kind}`) +
              " / " +
              target.target_name}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {choices("endpoint", endpoints.data?.data)}
        {choices("external-endpoint", external.data?.data)}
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
  const inherited = useGatewayPolicies(globalScope, readGlobal === true);
  const { data, error } = useGatewayPolicies({ workspace });
  const scope = selectedScope(workspace, params);
  const route = scope?.scope_type !== "workspace";
  return (
    <>
      <div className="space-y-1 rounded-md border bg-muted/30 p-4">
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
          <p role="alert">{inherited.error.message}</p>
        ) : inherited.data ? (
          <ChainSummary
            showIds
            chain={findChain(inherited.data.data, globalScope)}
          />
        ) : (
          <Loader className="size-4" />
        )}
      </div>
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
        {route && <TargetSelect workspace={workspace} />}
      </div>
      {error ? (
        <p role="alert">{error.message}</p>
      ) : !data ? (
        <Loader className="size-5" />
      ) : (
        scope && (
          <PolicyChainEditor
            key={new URLSearchParams(scope).toString()}
            scope={scope}
            chain={findChain(data.data, scope)}
            editable={!!write}
            title={
              scope.scope_type === "route"
                ? t(`gateway_policies.kind.${scope.target_kind}`) +
                  " / " +
                  scope.target_name
                : t("gateway_policies.workspaceChain", { workspace })
            }
          />
        )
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
