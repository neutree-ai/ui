import {
  Authenticated,
  type I18nProvider,
  Refine,
  type ResourceProps,
} from "@refinedev/core";
import { RefineKbar, RefineKbarProvider } from "@refinedev/kbar";
import routerProvider, {
  CatchAllNavigate,
  NavigateToResource,
} from "@refinedev/react-router";
import { HashRouter, Outlet, Route, Routes } from "react-router-dom";
import { ActiveAlertsButton } from "@/domains/alert/components/ActiveAlertsButton";
import { UnfinishedUploadsActivity } from "@/domains/model-registry/components/UnfinishedUploadsActivity";
import { ActivityCenter } from "@/foundation/components/ActivityCenter";
import { BaseLayout } from "@/foundation/components/BaseLayout";
import { DefaultLayout } from "@/foundation/components/DefaultLayout";
import { ModeToggle } from "@/foundation/components/ModeToggle";
import { dataProvider } from "@/foundation/providers/data-provider";
import { notificationProvider } from "@/foundation/providers/notification-provider";

import "./global.css";
import "./variables.css";

import {
  Activity,
  BarChart3,
  BellRing,
  BookOpen,
  Cpu,
  Database,
  FileStack,
  FileText,
  Gauge,
  Globe,
  HardDrive,
  Key,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  ListChecks,
  Network,
  Receipt,
  ScrollText,
  Server,
  Settings,
  ShieldCheck,
  Tag,
  User,
  UserCheck,
  Webhook,
} from "lucide-react";
import { lazy, Suspense } from "react";
import { Loader } from "@/foundation/components/Loader";
import { Logo } from "@/foundation/components/Logo";
import { UserDropdown } from "@/foundation/components/UserDropdown";
import { clientPostgrest } from "@/foundation/lib/api";
import { useTranslation } from "@/foundation/lib/i18n";
import { SSO_CALLBACK_ROUTE } from "@/foundation/lib/sso-callback";
import { authProvider } from "@/foundation/providers/auth-provider";
import WorkspaceSelect from "@/foundation/role/WorkspaceSelect";
import { PermissionGate } from "@/foundation/scene/PermissionGate";
import { YamlExportButton } from "@/foundation/scene/YamlExportButton";
import { YamlImportButton } from "@/foundation/scene/YamlImportButton";

const AuthPage = lazy(() =>
  import("./pages/auth/AuthPage").then((m) => ({ default: m.AuthPage })),
);
const SsoCallbackPage = lazy(() =>
  import("./pages/auth/SsoCallbackPage").then((m) => ({
    default: m.SsoCallbackPage,
  })),
);
const Dashboard = lazy(() => import("./pages/dashboard/Dashboard"));

const AlertsList = lazy(() =>
  import("./pages/alerts/list").then((m) => ({ default: m.AlertsList })),
);
const AlertRulesList = lazy(() =>
  import("./pages/alert-rules/list").then((m) => ({
    default: m.AlertRulesList,
  })),
);
const AlertReceiversList = lazy(() =>
  import("./pages/alert-receivers/list").then((m) => ({
    default: m.AlertReceiversList,
  })),
);
const AlertReceiversShow = lazy(() =>
  import("./pages/alert-receivers/show").then((m) => ({
    default: m.AlertReceiversShow,
  })),
);
const AlertReceiversEdit = lazy(() =>
  import("./pages/alert-receivers/edit").then((m) => ({
    default: m.AlertReceiversEdit,
  })),
);
const AlertReceiversCreate = lazy(() =>
  import("./pages/alert-receivers/create").then((m) => ({
    default: m.AlertReceiversCreate,
  })),
);

const GatewayPoliciesList = lazy(() => import("./pages/gateway-policies/list"));
const AITracesList = lazy(() =>
  import("./pages/ai-traces/list").then((m) => ({ default: m.AITracesList })),
);

const ApiKeysList = lazy(() =>
  import("./pages/api-keys/list").then((m) => ({ default: m.ApiKeysList })),
);
const ModelUsageList = lazy(() =>
  import("./pages/model-usage/list").then((m) => ({
    default: m.ModelUsageList,
  })),
);
const BillingPricesList = lazy(() =>
  import("./pages/billing/prices").then((m) => ({
    default: m.BillingPricesList,
  })),
);
const BillingCostList = lazy(() =>
  import("./pages/model-usage/cost").then((m) => ({
    default: m.BillingCostList,
  })),
);
const ApiKeysShow = lazy(() =>
  import("./pages/api-keys/show").then((m) => ({ default: m.ApiKeysShow })),
);

const ClustersList = lazy(() =>
  import("./pages/clusters/list").then((m) => ({ default: m.ClustersList })),
);
const ClustersShow = lazy(() =>
  import("./pages/clusters/show").then((m) => ({ default: m.ClustersShow })),
);
const ClustersEdit = lazy(() =>
  import("./pages/clusters/edit").then((m) => ({ default: m.ClustersEdit })),
);
const ClustersCreate = lazy(() =>
  import("./pages/clusters/create").then((m) => ({
    default: m.ClustersCreate,
  })),
);

const EndpointsList = lazy(() =>
  import("./pages/endpoints/list").then((m) => ({ default: m.EndpointsList })),
);
const EndpointsShow = lazy(() =>
  import("./pages/endpoints/show").then((m) => ({ default: m.EndpointsShow })),
);
const EndpointsEdit = lazy(() =>
  import("./pages/endpoints/edit").then((m) => ({ default: m.EndpointsEdit })),
);
const EndpointsCreate = lazy(() =>
  import("./pages/endpoints/create").then((m) => ({
    default: m.EndpointsCreate,
  })),
);

const ExternalEndpointsList = lazy(() =>
  import("./pages/external-endpoints/list").then((m) => ({
    default: m.ExternalEndpointsList,
  })),
);
const ExternalEndpointsShow = lazy(() =>
  import("./pages/external-endpoints/show").then((m) => ({
    default: m.ExternalEndpointsShow,
  })),
);
const ExternalEndpointsEdit = lazy(() =>
  import("./pages/external-endpoints/edit").then((m) => ({
    default: m.ExternalEndpointsEdit,
  })),
);
const ExternalEndpointsCreate = lazy(() =>
  import("./pages/external-endpoints/create").then((m) => ({
    default: m.ExternalEndpointsCreate,
  })),
);

const EnginesList = lazy(() =>
  import("./pages/engines/list").then((m) => ({ default: m.EnginesList })),
);
const EnginesShow = lazy(() =>
  import("./pages/engines/show").then((m) => ({ default: m.EnginesShow })),
);

const ImageRegistriesList = lazy(() =>
  import("./pages/image-registries/list").then((m) => ({
    default: m.ImageRegistriesList,
  })),
);
const ImageRegistriesShow = lazy(() =>
  import("./pages/image-registries/show").then((m) => ({
    default: m.ImageRegistriesShow,
  })),
);
const ImageRegistriesEdit = lazy(() =>
  import("./pages/image-registries/edit").then((m) => ({
    default: m.ImageRegistriesEdit,
  })),
);
const ImageRegistriesCreate = lazy(() =>
  import("./pages/image-registries/create").then((m) => ({
    default: m.ImageRegistriesCreate,
  })),
);

const OrganizationList = lazy(() =>
  import("./pages/organization/list").then((m) => ({
    default: m.OrganizationList,
  })),
);
const IdentitySourcesList = lazy(() =>
  import("./pages/identity-sources/list").then((m) => ({
    default: m.IdentitySourcesList,
  })),
);
const IdentitySourcesShow = lazy(() =>
  import("./pages/identity-sources/show").then((m) => ({
    default: m.IdentitySourcesShow,
  })),
);
const IdentitySourcesEdit = lazy(() =>
  import("./pages/identity-sources/edit").then((m) => ({
    default: m.IdentitySourcesEdit,
  })),
);
const IdentitySourcesCreate = lazy(() =>
  import("./pages/identity-sources/create").then((m) => ({
    default: m.IdentitySourcesCreate,
  })),
);

const LicenseShow = lazy(() =>
  import("./pages/license/show").then((m) => ({ default: m.LicenseShow })),
);

const ModelCatalogsList = lazy(() =>
  import("./pages/model-catalogs/list").then((m) => ({
    default: m.ModelCatalogsList,
  })),
);
const ModelCatalogsEdit = lazy(() =>
  import("./pages/model-catalogs/edit").then((m) => ({
    default: m.ModelCatalogsEdit,
  })),
);
const ModelCatalogsShow = lazy(() =>
  import("./pages/model-catalogs/show").then((m) => ({
    default: m.ModelCatalogsShow,
  })),
);

const ModelRegistriesList = lazy(() =>
  import("./pages/model-registries/list").then((m) => ({
    default: m.ModelRegistriesList,
  })),
);
const ModelRegistriesShow = lazy(() =>
  import("./pages/model-registries/show").then((m) => ({
    default: m.ModelRegistriesShow,
  })),
);
const ModelRegistriesEdit = lazy(() =>
  import("./pages/model-registries/edit").then((m) => ({
    default: m.ModelRegistriesEdit,
  })),
);
const ModelRegistriesCreate = lazy(() =>
  import("./pages/model-registries/create").then((m) => ({
    default: m.ModelRegistriesCreate,
  })),
);

const OemConfigShow = lazy(() =>
  import("./pages/oem-config/show").then((m) => ({ default: m.OemConfigShow })),
);

const RoleAssignmentsList = lazy(() =>
  import("./pages/role-assignments/list").then((m) => ({
    default: m.RoleAssignmentsList,
  })),
);
const RoleAssignmentsShow = lazy(() =>
  import("./pages/role-assignments/show").then((m) => ({
    default: m.RoleAssignmentsShow,
  })),
);
const RoleAssignmentsEdit = lazy(() =>
  import("./pages/role-assignments/edit").then((m) => ({
    default: m.RoleAssignmentsEdit,
  })),
);
const RoleAssignmentsCreate = lazy(() =>
  import("./pages/role-assignments/create").then((m) => ({
    default: m.RoleAssignmentsCreate,
  })),
);

const RolesList = lazy(() =>
  import("./pages/roles/list").then((m) => ({ default: m.RolesList })),
);
const RolesShow = lazy(() =>
  import("./pages/roles/show").then((m) => ({ default: m.RolesShow })),
);
const RolesEdit = lazy(() =>
  import("./pages/roles/edit").then((m) => ({ default: m.RolesEdit })),
);
const RolesCreate = lazy(() =>
  import("./pages/roles/create").then((m) => ({ default: m.RolesCreate })),
);

const LogSinksList = lazy(() =>
  import("./pages/log-sinks/list").then((m) => ({ default: m.LogSinksList })),
);
const LogSinksShow = lazy(() =>
  import("./pages/log-sinks/show").then((m) => ({ default: m.LogSinksShow })),
);
const LogSinksEdit = lazy(() =>
  import("./pages/log-sinks/edit").then((m) => ({ default: m.LogSinksEdit })),
);
const LogSinksCreate = lazy(() =>
  import("./pages/log-sinks/create").then((m) => ({
    default: m.LogSinksCreate,
  })),
);

const UsersList = lazy(() =>
  import("./pages/users/list").then((m) => ({ default: m.UsersList })),
);
const UsersShow = lazy(() =>
  import("./pages/users/show").then((m) => ({ default: m.UsersShow })),
);
const UsersEdit = lazy(() =>
  import("./pages/users/edit").then((m) => ({ default: m.UsersEdit })),
);
const UsersCreate = lazy(() =>
  import("./pages/users/create").then((m) => ({ default: m.UsersCreate })),
);

const WorkspacesList = lazy(() =>
  import("./pages/workspaces/list").then((m) => ({
    default: m.WorkspacesList,
  })),
);
const WorkspacesShow = lazy(() =>
  import("./pages/workspaces/show").then((m) => ({
    default: m.WorkspacesShow,
  })),
);
const WorkspacesCreate = lazy(() =>
  import("./pages/workspaces/create").then((m) => ({
    default: m.WorkspacesCreate,
  })),
);

const DatasetsList = lazy(() =>
  import("./pages/datasets/list").then((m) => ({ default: m.DatasetsList })),
);
const DatasetsCreate = lazy(() =>
  import("./pages/datasets/create").then((m) => ({
    default: m.DatasetsCreate,
  })),
);
const DatasetsShow = lazy(() =>
  import("./pages/datasets/show").then((m) => ({ default: m.DatasetsShow })),
);

const BenchmarksList = lazy(() =>
  import("./pages/benchmarks/list").then((m) => ({
    default: m.BenchmarksList,
  })),
);
const BenchmarksCreate = lazy(() =>
  import("./pages/benchmarks/create").then((m) => ({
    default: m.BenchmarksCreate,
  })),
);
const BenchmarksShow = lazy(() =>
  import("./pages/benchmarks/show").then((m) => ({
    default: m.BenchmarksShow,
  })),
);

export const resources: ResourceProps[] = [
  {
    name: "dashboard",
    list: "/dashboard",
    meta: {
      icon: <LayoutDashboard />,
    },
  },
  {
    name: "infrastructure",
  },
  {
    name: "clusters",
    list: "/:workspace/clusters",
    create: "/:workspace/clusters/create",
    edit: "/:workspace/clusters/edit/:id",
    show: "/:workspace/clusters/show/:id",
    meta: {
      icon: <HardDrive />,
      workspaced: true,
      idColumnName: "metadata->name",
      parent: "infrastructure",
    },
  },
  {
    name: "image_registries",
    list: "/:workspace/image-registries",
    create: "/:workspace/image-registries/create",
    edit: "/:workspace/image-registries/edit/:id",
    show: "/:workspace/image-registries/show/:id",
    meta: {
      icon: <Layers />,
      workspaced: true,
      idColumnName: "metadata->name",
      parent: "infrastructure",
    },
  },
  {
    name: "model_service",
  },
  {
    name: "model_registries",
    list: "/:workspace/model-registries",
    create: "/:workspace/model-registries/create",
    edit: "/:workspace/model-registries/edit/:id",
    show: "/:workspace/model-registries/show/:id",
    meta: {
      icon: <Database />,
      workspaced: true,
      idColumnName: "metadata->name",
      parent: "model_service",
    },
  },
  {
    name: "model_catalogs",
    list: "/:workspace/model-catalogs",
    show: "/:workspace/model-catalogs/show/:id",
    edit: "/:workspace/model-catalogs/edit/:id",
    meta: {
      icon: <BookOpen />,
      workspaced: true,
      idColumnName: "metadata->name",
      parent: "model_service",
    },
  },
  {
    name: "engines",
    list: "/:workspace/engines",
    show: "/:workspace/engines/show/:id",
    meta: {
      icon: <Cpu />,
      workspaced: true,
      idColumnName: "metadata->name",
      parent: "model_service",
    },
  },
  {
    name: "endpoints",
    list: "/:workspace/endpoints",
    create: "/:workspace/endpoints/create",
    edit: "/:workspace/endpoints/edit/:id",
    show: "/:workspace/endpoints/show/:id",
    meta: {
      icon: <Server />,
      workspaced: true,
      idColumnName: "metadata->name",
      parent: "model_service",
    },
  },
  {
    name: "evaluation",
  },
  {
    name: "benchmarks",
    list: "/:workspace/benchmarks",
    create: "/:workspace/benchmarks/create",
    show: "/:workspace/benchmarks/show/:id",
    meta: {
      icon: <Gauge />,
      workspaced: true,
      idColumnName: "metadata->name",
      parent: "evaluation",
      requiredPermission: "benchmark:read",
      permissionScope: "workspace",
    },
  },
  {
    name: "datasets",
    list: "/:workspace/datasets",
    create: "/:workspace/datasets/create",
    show: "/:workspace/datasets/show/:id",
    meta: {
      icon: <FileStack />,
      workspaced: true,
      idColumnName: "metadata->name",
      parent: "evaluation",
      requiredPermission: "dataset:read",
      permissionScope: "workspace",
    },
  },
  {
    name: "model_gateway",
  },
  {
    name: "external_endpoints",
    list: "/:workspace/external-endpoints",
    create: "/:workspace/external-endpoints/create",
    edit: "/:workspace/external-endpoints/edit/:id",
    show: "/:workspace/external-endpoints/show/:id",
    meta: {
      icon: <Globe />,
      workspaced: true,
      idColumnName: "metadata->name",
      parent: "model_gateway",
    },
  },
  {
    name: "api_keys",
    list: "/:workspace/api-keys",
    show: "/:workspace/api-keys/show/:id",
    meta: {
      icon: <Key />,
      workspaced: true,
      idColumnName: "metadata->name",
      parent: "model_gateway",
    },
  },
  {
    name: "gateway_policies",
    list: "/:workspace/gateway-policies",
    meta: {
      icon: <ShieldCheck />,
      workspaced: true,
      parent: "model_gateway",
      requiredPermission: "gateway_policy:read",
      permissionScope: "workspace",
    },
  },
  {
    name: "observability",
  },
  {
    name: "ai_traces",
    list: "/:workspace/ai-traces",
    meta: {
      icon: <Activity />,
      workspaced: true,
      parent: "observability",
    },
  },
  {
    // Opened from the Access Log page, not the menu. Global, so no workspace.
    name: "log_sinks",
    list: "/log-forwarding",
    create: "/log-forwarding/create",
    edit: "/log-forwarding/edit/:id",
    show: "/log-forwarding/show/:id",
    meta: {
      icon: <ScrollText />,
      idColumnName: "metadata->name",
      parent: "ai_traces",
      hide: true,
      requiredPermission: "log_sink:read",
    },
  },
  {
    name: "model_usage",
    list: "/:workspace/model-usage",
    meta: {
      icon: <BarChart3 />,
      workspaced: true,
      parent: "observability",
    },
  },
  {
    name: "billing_cost",
    list: "/:workspace/billing/cost",
    meta: {
      icon: <Receipt />,
      workspaced: true,
      parent: "observability",
    },
  },
  {
    name: "billing_prices",
    list: "/:workspace/billing/prices",
    meta: {
      icon: <Tag />,
      workspaced: true,
      parent: "billing_cost",
      hide: true,
    },
  },
  {
    name: "alerts",
    list: "/:workspace/alerts",
    meta: {
      icon: <BellRing />,
      workspaced: true,
      parent: "observability",
      requiredPermission: "alert:read",
      // Read per workspace, as the alert's workspace column is checked.
      permissionScope: "workspace",
    },
  },
  {
    name: "alert_rules",
    // Built into neutree-core, so the same in every workspace.
    list: "/alert-rules",
    meta: {
      icon: <ListChecks />,
      parent: "alerts",
      hide: true,
      // The API checks the grant globally.
      requiredPermission: "alert:read",
      permissionScope: "global",
    },
  },
  {
    name: "alert_receivers",
    // Global, like log sinks: a receiver picks workspaces by its match labels.
    list: "/alert-receivers",
    create: "/alert-receivers/create",
    edit: "/alert-receivers/edit/:id",
    show: "/alert-receivers/show/:id",
    meta: {
      icon: <Webhook />,
      idColumnName: "metadata->name",
      parent: "alerts",
      hide: true,
      requiredPermission: "alert_receiver:read",
      permissionScope: "global",
    },
  },
  {
    name: "access_control",
  },
  {
    name: "workspaces",
    list: "/workspaces",
    create: "/workspaces/create",
    edit: "/workspaces/edit/:id",
    show: "/workspaces/show/:id",
    meta: {
      icon: <LayoutTemplate />,
      idColumnName: "metadata->name",
      parent: "access_control",
    },
  },
  {
    name: "user_profiles",
    list: "/user-profiles",
    create: "/user-profiles/create",
    edit: "/user-profiles/edit/:id",
    show: "/user-profiles/show/:id",
    meta: {
      icon: <User />,
      idColumnName: "metadata->name",
      parent: "access_control",
    },
  },
  {
    name: "organization",
    list: "/organization",
    meta: {
      icon: <Network />,
      parent: "access_control",
      // Also granted on an OrgUnit subtree (department admins), or on a
      // Team (team admins).
      requiredPermission: ["org_unit:read", "team:read"],
    },
  },
  {
    name: "roles",
    list: "/roles",
    create: "/roles/create",
    edit: "/roles/edit/:id",
    show: "/roles/show/:id",
    meta: {
      icon: <UserCheck />,
      idColumnName: "metadata->name",
      parent: "access_control",
    },
  },
  {
    name: "role_assignments",
    list: "/role-assignments",
    create: "/role-assignments/create",
    edit: "/role-assignments/edit/:id",
    show: "/role-assignments/show/:id",
    meta: {
      icon: <FileText />,
      idColumnName: "metadata->name",
      parent: "access_control",
    },
  },
  {
    name: "identity_sources",
    list: "/identity-sources",
    create: "/identity-sources/create",
    edit: "/identity-sources/edit/:id",
    show: "/identity-sources/show/:id",
    meta: {
      icon: <ShieldCheck />,
      parent: "access_control",
      idColumnName: "metadata->name",
      // Global and admin-only: hidden from users without it.
      requiredPermission: "identity_source:read",
    },
  },
  {
    name: "settings",
  },
  // {
  //   name: "vram_calculator",
  //   list: "/vram-calculator",
  //   meta: {
  //     icon: <Calculator />,
  //     parent: "settings",
  //   },
  // },
  {
    name: "oem_configs",
    list: "/oem-configs",
    meta: {
      icon: <Settings />,
      parent: "settings",
      idColumnName: "metadata->name",
    },
  },
  {
    name: "license",
    list: "/license",
    meta: {
      icon: <FileText />,
      parent: "settings",
    },
  },
];

function App({ i18nProvider }: { i18nProvider: I18nProvider }) {
  const { t } = useTranslation();

  return (
    <HashRouter>
      <RefineKbarProvider>
        <Refine
          dataProvider={dataProvider(clientPostgrest)}
          routerProvider={routerProvider}
          authProvider={authProvider}
          // options={{
          //   syncWithLocation: true,
          //   warnWhenUnsavedChanges: true,
          //   useNewQueryKeys: true,
          // }}
          notificationProvider={notificationProvider}
          resources={resources.map((r) => ({
            ...r,
            meta: {
              ...r.meta,
              title: t(`${r.name}.title`),
              label: t(`${r.name}.title`),
            },
          }))}
          i18nProvider={i18nProvider}
          options={{
            disableTelemetry: true,
            // reactQuery: {
            //   clientConfig: {
            //     defaultOptions: {
            //       queries: {
            //         refetchInterval: 3000,
            //       },
            //     },
            //   },
            // },
          }}
        >
          <BaseLayout>
            <Routes>
              {/* main route */}
              <Route
                element={
                  <Authenticated
                    key="authenticated-routes"
                    fallback={<CatchAllNavigate to="/login" />}
                  >
                    <DefaultLayout
                      defaultLayout={[]}
                      navCollapsedSize={4}
                      logo={{
                        default: <Logo />,
                        collapsed: <Logo collapsed />,
                      }}
                      navbar={{
                        leftSide: (
                          <>
                            <WorkspaceSelect />
                          </>
                        ),
                        rightSide: (
                          <>
                            <div className="mr-2 flex gap-2">
                              <YamlImportButton />
                              <YamlExportButton />
                            </div>
                            <UnfinishedUploadsActivity />
                            <ActiveAlertsButton />
                            <ActivityCenter />
                            <ModeToggle />
                            <UserDropdown />
                          </>
                        ),
                      }}
                    >
                      <Suspense
                        fallback={
                          <div className="flex h-full items-center justify-center">
                            <Loader className="w-16 text-muted-foreground" />
                          </div>
                        }
                      >
                        <Outlet />
                      </Suspense>
                    </DefaultLayout>
                  </Authenticated>
                }
              >
                <Route
                  index
                  element={<NavigateToResource resource="dashboard" />}
                />
                <Route path="/dashboard" index element={<Dashboard />} />
                {/* <Route path="/vram-calculator" element={<VRAMCalculator />} /> */}

                <Route
                  path="/update-password"
                  element={<AuthPage type="updatePassword" />}
                />

                <Route path="/license" element={<LicenseShow />} />

                <Route path="/workspaces">
                  <Route index element={<WorkspacesList />} />
                  <Route path="show/:id" element={<WorkspacesShow />} />
                  <Route path="create" element={<WorkspacesCreate />} />
                </Route>
                <Route path="/:workspace/clusters">
                  <Route index element={<ClustersList />} />
                  <Route path="show/:id" element={<ClustersShow />} />
                  <Route path="edit/:id" element={<ClustersEdit />} />
                  <Route path="create" element={<ClustersCreate />} />
                </Route>
                <Route path="/:workspace/model-registries">
                  <Route index element={<ModelRegistriesList />} />
                  <Route path="show/:id" element={<ModelRegistriesShow />} />
                  <Route path="edit/:id" element={<ModelRegistriesEdit />} />
                  <Route path="create" element={<ModelRegistriesCreate />} />
                </Route>
                <Route path="/:workspace/model-catalogs">
                  <Route index element={<ModelCatalogsList />} />
                  <Route path="show/:id" element={<ModelCatalogsShow />} />
                  <Route path="edit/:id" element={<ModelCatalogsEdit />} />
                </Route>
                <Route path="/:workspace/image-registries">
                  <Route index element={<ImageRegistriesList />} />
                  <Route path="show/:id" element={<ImageRegistriesShow />} />
                  <Route path="edit/:id" element={<ImageRegistriesEdit />} />
                  <Route path="create" element={<ImageRegistriesCreate />} />
                </Route>
                <Route path="/:workspace/engines">
                  <Route index element={<EnginesList />} />
                  <Route path="show/:id" element={<EnginesShow />} />
                </Route>
                <Route path="/:workspace/endpoints">
                  <Route index element={<EndpointsList />} />
                  <Route path="show/:id" element={<EndpointsShow />} />
                  <Route path="edit/:id" element={<EndpointsEdit />} />
                  <Route path="create" element={<EndpointsCreate />} />
                </Route>
                <Route
                  path="/:workspace/datasets"
                  element={
                    <PermissionGate permission="dataset:read" scope="workspace">
                      <Outlet />
                    </PermissionGate>
                  }
                >
                  <Route index element={<DatasetsList />} />
                  <Route path="create" element={<DatasetsCreate />} />
                  <Route path="show/:id" element={<DatasetsShow />} />
                </Route>
                <Route
                  path="/:workspace/benchmarks"
                  element={
                    <PermissionGate
                      permission="benchmark:read"
                      scope="workspace"
                    >
                      <Outlet />
                    </PermissionGate>
                  }
                >
                  <Route index element={<BenchmarksList />} />
                  <Route path="create" element={<BenchmarksCreate />} />
                  <Route path="show/:id" element={<BenchmarksShow />} />
                </Route>
                <Route path="/:workspace/external-endpoints">
                  <Route index element={<ExternalEndpointsList />} />
                  <Route path="show/:id" element={<ExternalEndpointsShow />} />
                  <Route path="edit/:id" element={<ExternalEndpointsEdit />} />
                  <Route path="create" element={<ExternalEndpointsCreate />} />
                </Route>
                <Route path="/user-profiles">
                  <Route index element={<UsersList />} />
                  <Route path="show/:id" element={<UsersShow />} />
                  <Route path="edit/:id" element={<UsersEdit />} />
                  <Route path="create" element={<UsersCreate />} />
                </Route>
                <Route path="/roles">
                  <Route index element={<RolesList />} />
                  <Route path="show/:id" element={<RolesShow />} />
                  <Route path="edit/:id" element={<RolesEdit />} />
                  <Route path="create" element={<RolesCreate />} />
                </Route>
                <Route path="/role-assignments">
                  <Route index element={<RoleAssignmentsList />} />
                  <Route path="show/:id" element={<RoleAssignmentsShow />} />
                  <Route path="edit/:id" element={<RoleAssignmentsEdit />} />
                  <Route path="create" element={<RoleAssignmentsCreate />} />
                </Route>
                <Route path="/log-forwarding">
                  <Route index element={<LogSinksList />} />
                  <Route path="show/:id" element={<LogSinksShow />} />
                  <Route path="edit/:id" element={<LogSinksEdit />} />
                  <Route path="create" element={<LogSinksCreate />} />
                </Route>
                <Route path="/:workspace/api-keys">
                  <Route index element={<ApiKeysList />} />
                  <Route path="show/:id" element={<ApiKeysShow />} />
                </Route>
                <Route
                  path="/:workspace/gateway-policies"
                  element={<GatewayPoliciesList />}
                />
                <Route path="/:workspace/ai-traces">
                  <Route index element={<AITracesList />} />
                </Route>
                <Route path="/:workspace/model-usage">
                  <Route index element={<ModelUsageList />} />
                </Route>
                <Route path="/:workspace/billing/prices">
                  <Route index element={<BillingPricesList />} />
                </Route>
                <Route path="/:workspace/billing/cost">
                  <Route index element={<BillingCostList />} />
                </Route>
                <Route
                  path="/:workspace/alerts"
                  element={
                    <PermissionGate permission="alert:read" scope="workspace">
                      <Outlet />
                    </PermissionGate>
                  }
                >
                  <Route index element={<AlertsList />} />
                </Route>
                <Route
                  path="/alert-rules"
                  element={
                    <PermissionGate permission="alert:read" scope="global">
                      <Outlet />
                    </PermissionGate>
                  }
                >
                  <Route index element={<AlertRulesList />} />
                </Route>
                <Route
                  path="/alert-receivers"
                  element={
                    <PermissionGate
                      permission="alert_receiver:read"
                      scope="global"
                    >
                      <Outlet />
                    </PermissionGate>
                  }
                >
                  <Route index element={<AlertReceiversList />} />
                  <Route path="show/:id" element={<AlertReceiversShow />} />
                  <Route path="edit/:id" element={<AlertReceiversEdit />} />
                  <Route path="create" element={<AlertReceiversCreate />} />
                </Route>
                <Route
                  path="/organization"
                  element={
                    <PermissionGate permission={["org_unit:read", "team:read"]}>
                      <Outlet />
                    </PermissionGate>
                  }
                >
                  <Route index element={<OrganizationList />} />
                </Route>
                <Route
                  path="/identity-sources"
                  element={
                    <PermissionGate permission="identity_source:read">
                      <Outlet />
                    </PermissionGate>
                  }
                >
                  <Route index element={<IdentitySourcesList />} />
                  <Route path="show/:id" element={<IdentitySourcesShow />} />
                  <Route path="edit/:id" element={<IdentitySourcesEdit />} />
                  <Route path="create" element={<IdentitySourcesCreate />} />
                </Route>
                <Route path="/oem-configs">
                  <Route index element={<OemConfigShow />} />
                </Route>
              </Route>

              {/* auth route */}
              <Route
                element={
                  <Authenticated
                    key="auth-pages"
                    fallback={
                      <Suspense
                        fallback={
                          <div className="flex h-screen items-center justify-center">
                            <Loader className="w-16 text-muted-foreground" />
                          </div>
                        }
                      >
                        <Outlet />
                      </Suspense>
                    }
                  >
                    <NavigateToResource resource="dashboard" />
                  </Authenticated>
                }
              >
                <Route
                  path="/login"
                  element={<AuthPage type="login" formProps={{}} />}
                />
                <Route
                  path="/forgot-password"
                  element={<AuthPage type="forgotPassword" />}
                />
              </Route>

              {/* SSO return: open to everyone, it is what signs the user in */}
              <Route
                path={SSO_CALLBACK_ROUTE}
                element={
                  <Suspense
                    fallback={
                      <div className="flex h-screen items-center justify-center">
                        <Loader className="w-16 text-muted-foreground" />
                      </div>
                    }
                  >
                    <SsoCallbackPage />
                  </Suspense>
                }
              />

              {/* fallback */}
              <Route
                element={
                  <Authenticated key="catch-all">
                    <Outlet />
                  </Authenticated>
                }
              >
                <Route
                  path="*"
                  element={<div>{t("pages.error.unknown")}</div>}
                />
              </Route>
            </Routes>
          </BaseLayout>
          <RefineKbar />
        </Refine>
      </RefineKbarProvider>
    </HashRouter>
  );
}

export default App;
