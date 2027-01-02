import { onCallReceiver } from "../../src/domains/alert-receiver/testing/visual-fixtures";
import {
  apiKeyListRpc,
  blankDescriptionApiKey,
  unusedApiKey,
  usedApiKey,
} from "../../src/domains/api-key/testing/visual-fixtures";
import {
  billingTargets,
  billingVersions,
  costByDepartment,
  costDetailPage,
  costEmpty,
} from "../../src/domains/billing/testing/visual-fixtures";
import {
  bareKubernetesCluster,
  clusterVersions,
  emptySshCluster,
  gpuCluster,
  gpuObservedCluster,
  kubernetesCluster,
  sshCluster,
  upgradingCluster,
} from "../../src/domains/cluster/testing/visual-fixtures";
import {
  chatEndpoint,
  endpointFormCustom,
  endpointFormTables,
  gpuDeviceSamples,
  gpuEndpoints,
  gpuReplicaSamples,
  pausedEndpoint,
  unversionedEngineEndpoint,
} from "../../src/domains/endpoint/testing/visual-fixtures";
import {
  deletedEngine,
  engines,
  failedEngine,
  pendingEngine,
  vllmEngine,
} from "../../src/domains/engine/testing/visual-fixtures";
import {
  legacyExternalEndpoint,
  routedExternalEndpoint,
} from "../../src/domains/external-endpoint/testing/visual-fixtures";
import {
  averyPolicy,
  pilotPolicy,
  pilotPool,
  platformPolicy,
  platformPool,
  platformSubjects,
  researchPolicy,
  researchPool,
  researchSubjects,
} from "../../src/domains/group-policy/testing/visual-fixtures";
import {
  deletingLdapSource,
  failedSyncLdapSource,
  identitySources,
  ldapSource,
  oidcSource,
  pausedLdapSource,
  syncedLdapSource,
  syncingLdapSource,
  unsyncedLdapSource,
  untestedOidcSource,
} from "../../src/domains/identity-source/testing/visual-fixtures";
import {
  activeLicense,
  expiredLicense,
  unlimitedLicense,
} from "../../src/domains/license/testing/visual-fixtures";
import {
  connectionTestAnswers,
  failingSink,
  healthySink,
  logSinks,
  pendingS3Sink,
  s3Sink,
} from "../../src/domains/log-sink/testing/visual-fixtures";
import {
  catalogEngines,
  modelCatalogs,
  plainCatalog,
  recipeCatalog,
} from "../../src/domains/model-catalog/testing/visual-fixtures";
import {
  chatModelReferences,
  chatModelV1,
  chatModelV2,
  measuredRegistry,
  modelRegistries,
  privateRegistryModels,
  publicRegistry,
  publicRegistryModels,
  tinyChatMain,
  unreachableRegistry,
} from "../../src/domains/model-registry/testing/visual-fixtures";
import {
  applicationUsageRows,
  keyUsageRows,
  USAGE_RANGE,
  userUsageRows,
} from "../../src/domains/model-usage/testing/visual-fixtures";
import {
  adminProfile,
  allOrgUnitMembers,
  averyMembership,
  averyProfile,
  averyTeams,
  memberProfiles,
  orgUnits,
  pilotTeam,
  platformMembers,
  platformSubtreeMembers,
  researchTeam,
  sreTeam,
  teamMembersOf,
  teams,
} from "../../src/domains/organization/testing/visual-fixtures";
import { roles } from "../../src/domains/role/testing/visual-fixtures";
import {
  adminGlobalAssignment,
  averyEffectiveAssignments,
  blakeWorkspaceAssignment,
  platformSubtreeAssignment,
  researchAssignments,
  researchTeamAdminAssignment,
  roleAssignments,
} from "../../src/domains/role-assignment/testing/visual-fixtures";
import {
  defaultAppPermissions,
  disabledApp,
  emptyAppPermissions,
  reportBot,
  storedAppPermissions,
} from "../../src/domains/service-account/testing/visual-fixtures";
import type { TeamApplicationPermissions } from "../../src/domains/service-account/types";
import { workspaces } from "../../src/domains/workspace/testing/visual-fixtures";
import { VISUAL_WORKSPACE } from "../../src/foundation/testing/visual-fixtures";
import type { MockData } from "./mock-backend";

export type Screen = {
  /** File-safe name; the report matches base and head screens by it. */
  id: string;
  /** The hash route to open. */
  route: string;
  /** What the page reads from the API. */
  data: MockData;
  /** Exact text that is on screen once the page has rendered its data, on base and head alike. */
  ready: string;
};

const record = (table: string, row: { metadata: { name: string } }) => ({
  tables: { [table]: [row] },
});

const observations = (
  resource: "clusters" | "endpoints",
  name: string,
  samples: unknown[],
) => ({
  [`${resource}/${VISUAL_WORKSPACE}/${name}/accelerator-observations`]: {
    status: "ok",
    samples,
  },
});

const clusterGpuObservations = observations(
  "clusters",
  gpuObservedCluster.metadata.name,
  [...gpuDeviceSamples, ...gpuReplicaSamples],
);

/** An Endpoint on cluster-g with its replica readings, one per utilization scope. */
const gpuEndpointScreen = (endpoint: (typeof gpuEndpoints)[number]): Screen => {
  const name = endpoint.metadata.name;
  return {
    id: `endpoint-${name}`,
    route: `/${VISUAL_WORKSPACE}/endpoints/show/${name}`,
    data: {
      tables: { endpoints: [endpoint], clusters: [gpuObservedCluster] },
      custom: {
        ...observations(
          "endpoints",
          name,
          gpuReplicaSamples.filter((sample) => sample.labels.endpoint === name),
        ),
        ...clusterGpuObservations,
      },
    },
    ready: name,
  };
};

const license = (id: string, body: unknown, ready: string): Screen => ({
  id: `license-${id}`,
  route: "/license",
  data: { custom: { license: body } },
  ready,
});

const logSink = (
  id: string,
  row: typeof healthySink,
  ready = row.metadata.name,
): Screen => ({
  id: `log-sink-${id}`,
  route: `/log-forwarding/show/${row.metadata.name}`,
  data: record("log_sinks", row),
  ready,
});

const identitySource = (
  id: string,
  row: typeof oidcSource,
  ready: string,
): Screen => ({
  id: `identity-source-${id}`,
  route: `/identity-sources/show/${row.metadata.name}`,
  data: record("identity_sources", row),
  ready,
});

const cluster = (id: string, row: typeof sshCluster): Screen => ({
  id: `cluster-${id}`,
  route: `/${VISUAL_WORKSPACE}/clusters/show/${row.metadata.name}`,
  data: record("clusters", row),
  ready: row.metadata.name,
});

const apiKey = (id: string, row: typeof usedApiKey, ready: string): Screen => ({
  id: `api-key-${id}`,
  route: `/${VISUAL_WORKSPACE}/api-keys/show/${row.metadata.name}`,
  data: {
    ...record("api_keys", row),
    rpc: { list_api_key_projects: [], list_invokable_models: [] },
  },
  ready,
});

const externalEndpoint = (
  id: string,
  row: typeof routedExternalEndpoint,
  page: "show" | "edit",
  endpoints = [chatEndpoint],
): Screen => ({
  id: `external-endpoint-${id}`,
  route: `/${VISUAL_WORKSPACE}/external-endpoints/${page}/${row.metadata.name}`,
  data: {
    tables: { external_endpoints: [row], endpoints },
  },
  // A route card names its model only once the record has loaded.
  ready: page === "show" ? row.metadata.name : "Configuration: chat",
});

// A member's email shows once the members, and with them the page, have loaded.
const MEMBERS_READY = averyProfile.spec?.email ?? "";

/** The Teams tab with `team` selected, its members, policy and applications. */
const organizationTeam = (
  id: string,
  team: typeof researchTeam,
  extra: {
    policy?: unknown;
    pool?: unknown;
    assignments?: unknown[];
    appPermissions?: TeamApplicationPermissions;
  },
): Screen => ({
  id: `organization-team-${id}`,
  route: `/organization?tab=teams&team=${team.metadata.name}`,
  data: {
    tables: {
      teams,
      team_members: teamMembersOf(team),
      user_profiles: memberProfiles,
      org_units: orgUnits,
      org_unit_members: allOrgUnitMembers,
      group_policies: extra.policy ? [extra.policy] : [],
      role_assignments: extra.assignments ?? [],
      service_accounts: [reportBot, disabledApp],
      api_keys: [],
      // The choices of the application permissions dialog.
      roles,
      workspaces,
    },
    rpc: {
      get_scope_subject_policies: researchSubjects,
      get_group_token_pools: extra.pool ? [extra.pool] : [],
      get_user_group_policy: averyPolicy,
      get_team_application_permissions: [
        extra.appPermissions ?? defaultAppPermissions,
      ],
    },
  },
  ready: MEMBERS_READY,
});

const userProfiles = [adminProfile, ...memberProfiles];

// A user cell reads its one profile by id; the table alone would answer every
// id with the first profile.
const userCells = Object.fromEntries(
  userProfiles.map((row) => [
    `user_profiles?select=*&offset=0&limit=10&id=eq.${row.id}`,
    [row],
  ]),
);

/** What the role assignment pages read: subjects, scopes and roles. */
const roleAssignmentData = (rows: unknown[]): MockData => ({
  tables: {
    role_assignments: rows,
    user_profiles: userProfiles,
    teams,
    org_units: orgUnits,
    roles,
    workspaces,
  },
  // A multi-workspace license: the workspace scope is offered.
  custom: { license: activeLicense, ...userCells },
});

const roleAssignmentShow = (
  id: string,
  row: typeof adminGlobalAssignment,
): Screen => ({
  id: `role-assignment-show-${id}`,
  route: `/role-assignments/show/${row.metadata.name}`,
  data: roleAssignmentData([row]),
  ready: row.metadata.name,
});

const roleAssignmentEdit = (
  id: string,
  row: typeof adminGlobalAssignment,
  ready: string,
): Screen => ({
  id: `role-assignment-edit-${id}`,
  route: `/role-assignments/edit/${row.metadata.name}`,
  data: roleAssignmentData([row]),
  ready,
});

// The form's labels render before its data; the capture then waits for the
// network to settle, which loads the options and the license.
const FORM_READY = "Policy Scope";

/** The user page, with what its organization and role sections read. */
const userAccessData = (effective: unknown[]): MockData => ({
  tables: {
    user_profiles: [
      { ...averyProfile, api_version: "v1", kind: "UserProfile" },
    ],
    org_units: orgUnits,
    org_unit_members: [averyMembership],
    teams,
    team_members: averyTeams,
    role_assignments: [],
  },
  rpc: {
    get_user_group_policy: averyPolicy,
    get_user_effective_role_assignments: effective,
  },
});

/** The models sub-API path of a registry, relative to the API root. */
const registryModelsPath = (row: typeof measuredRegistry) =>
  `workspaces/${VISUAL_WORKSPACE}/model_registries/${row.metadata.name}/models`;

const MEASURED_MODELS = registryModelsPath(measuredRegistry);
const PUBLIC_MODELS = registryModelsPath(publicRegistry);

/**
 * The measured registry's page: its listing is served as a table so it carries
 * a total, a version's detail by query, and the readme, delete and save of the
 * model drawer are refused the way the server refuses them.
 */
const measuredRegistryData: MockData = {
  tables: {
    model_registries: [measuredRegistry],
    [MEASURED_MODELS]: privateRegistryModels,
  },
  custom: {
    [`${MEASURED_MODELS}/chat-model?version=v2`]: chatModelV2,
    [`${MEASURED_MODELS}/chat-model?version=v1`]: chatModelV1,
  },
  errors: {
    [`GET ${MEASURED_MODELS}/chat-model/readme`]: {
      status: 404,
      body: { message: "no model card", reason: "not_found" },
    },
    [`DELETE ${MEASURED_MODELS}/chat-model?version=v2`]: {
      status: 409,
      body: {
        message: "model is referenced",
        code: "10131",
        references: chatModelReferences,
      },
    },
    [`PATCH ${MEASURED_MODELS}/chat-model?version=v1`]: {
      status: 409,
      body: {
        message: "alias already in use",
        conflict: { kind: "Model", name: "chat-model", version: "v2" },
      },
    },
  },
};

const modelCatalog = (
  id: string,
  row: typeof recipeCatalog,
  page: "show" | "edit",
): Screen => ({
  id: `model-catalog-${id}`,
  route: `/${VISUAL_WORKSPACE}/model-catalogs/${page}/${row.metadata.name}`,
  data: {
    tables: {
      model_catalogs: [row],
      engines: catalogEngines,
      model_registries: [measuredRegistry],
      [MEASURED_MODELS]: privateRegistryModels,
    },
  },
  ready: row.metadata.name,
});

const engineShow = (
  id: string,
  row: (typeof engines)[number],
  query = "",
): Screen => ({
  id: `engine-show-${id}`,
  route: `/${VISUAL_WORKSPACE}/engines/show/${row.metadata.name}${query}`,
  data: { tables: { engines: [row] } },
  ready: row.metadata.name,
});

/** Every page the visual diff screenshots; add one entry per screen. */
/**
 * The model usage page over the fixture week: `query` picks the scope and tab,
 * `groupRows` answers every get_usage_by_group call (the mock keys RPCs by
 * name only, so a screen reads one kind of group).
 */
const modelUsage = (
  id: string,
  query: string,
  groupRows: unknown[],
  ready: string,
): Screen => ({
  id: `model-usage-${id}`,
  route: `/${VISUAL_WORKSPACE}/model-usage?${query}&from=${USAGE_RANGE.from}&to=${USAGE_RANGE.to}`,
  data: {
    tables: {
      org_units: orgUnits,
      teams,
      service_accounts: [reportBot, disabledApp],
      team_members: teamMembersOf(researchTeam),
    },
    rpc: {
      get_readable_usage_teams: teams,
      get_usage_by_dimension: keyUsageRows,
      get_usage_by_group: groupRows,
    },
  },
  ready,
});

export const screens: Screen[] = [
  license("active", activeLicense, "Example Corp"),
  license("unlimited", unlimitedLicense, "Perpetual"),
  license("expired", expiredLicense, "Trial"),

  logSink("healthy", healthySink),
  logSink("failing", failingSink),
  logSink("s3", s3Sink),

  identitySource("oidc", oidcSource, "Corporate SSO"),
  identitySource("ldap", ldapSource, "office-ldap"),
  identitySource("untested", untestedOidcSource, "staging-sso"),
  identitySource("synced", syncedLdapSource, "HQ Directory"),
  identitySource("unsynced", unsyncedLdapSource, "branch-ldap"),
  identitySource("syncing", syncingLdapSource, "lab-ldap"),
  identitySource("sync-failed", failedSyncLdapSource, "west-ldap"),
  identitySource("paused", pausedLdapSource, "Legacy Directory"),
  identitySource("deleting", deletingLdapSource, "retired-ldap"),
  {
    id: "identity-source-list",
    route: "/identity-sources",
    data: { tables: { identity_sources: identitySources } },
    ready: deletingLdapSource.metadata.name,
  },
  {
    id: "identity-source-create",
    route: "/identity-sources/create",
    data: { tables: { identity_sources: [] } },
    ready: "Service Account",
  },
  {
    // The sync fields show once the stored source has loaded.
    id: "identity-source-edit-ldap",
    route: `/identity-sources/edit/${syncedLdapSource.metadata.name}`,
    data: record("identity_sources", syncedLdapSource),
    ready: "Sync Interval (seconds)",
  },
  {
    // The OIDC fields show once the stored source has loaded.
    id: "identity-source-edit-oidc",
    route: `/identity-sources/edit/${oidcSource.metadata.name}`,
    data: record("identity_sources", oidcSource),
    ready: "Redirects",
  },

  cluster("ssh", sshCluster),
  cluster("ssh-empty", emptySshCluster),
  cluster("kubernetes", kubernetesCluster),
  cluster("kubernetes-bare", bareKubernetesCluster),
  cluster("no-phase", { ...sshCluster, status: undefined }),
  {
    id: "cluster-gpu",
    route: `/${VISUAL_WORKSPACE}/clusters/show/${gpuCluster.metadata.name}`,
    data: { ...record("clusters", gpuCluster), custom: clusterVersions },
    ready: gpuCluster.metadata.name,
  },
  {
    id: "cluster-gpu-observed",
    route: `/${VISUAL_WORKSPACE}/clusters/show/${gpuObservedCluster.metadata.name}`,
    data: {
      tables: { clusters: [gpuObservedCluster], endpoints: gpuEndpoints },
      custom: { ...clusterVersions, ...clusterGpuObservations },
    },
    ready: gpuObservedCluster.metadata.name,
  },
  ...gpuEndpoints.map(gpuEndpointScreen),
  {
    id: "cluster-list-versions",
    route: `/${VISUAL_WORKSPACE}/clusters`,
    data: {
      tables: { clusters: [sshCluster, upgradingCluster, gpuCluster] },
      custom: clusterVersions,
    },
    ready: gpuCluster.metadata.name,
  },

  {
    id: "endpoint-list",
    route: `/${VISUAL_WORKSPACE}/endpoints`,
    data: { tables: { endpoints: [chatEndpoint, pausedEndpoint] } },
    ready: pausedEndpoint.metadata.name,
  },
  {
    id: "endpoint-show",
    route: `/${VISUAL_WORKSPACE}/endpoints/show/${chatEndpoint.metadata.name}`,
    data: record("endpoints", chatEndpoint),
    ready: chatEndpoint.metadata.name,
  },
  {
    id: "endpoint-show-paused",
    route: `/${VISUAL_WORKSPACE}/endpoints/show/${pausedEndpoint.metadata.name}`,
    data: record("endpoints", pausedEndpoint),
    ready: pausedEndpoint.metadata.name,
  },
  {
    id: "endpoint-engine-unversioned",
    route: `/${VISUAL_WORKSPACE}/endpoints/show/${unversionedEngineEndpoint.metadata.name}`,
    data: record("endpoints", unversionedEngineEndpoint),
    ready: unversionedEngineEndpoint.metadata.name,
  },
  {
    id: "endpoint-no-phase",
    route: `/${VISUAL_WORKSPACE}/endpoints/show/${unversionedEngineEndpoint.metadata.name}`,
    data: record("endpoints", {
      ...unversionedEngineEndpoint,
      status: undefined,
    }),
    ready: unversionedEngineEndpoint.metadata.name,
  },
  {
    id: "endpoint-edit",
    route: `/${VISUAL_WORKSPACE}/endpoints/edit/${chatEndpoint.metadata.name}`,
    data: {
      tables: {
        endpoints: [chatEndpoint],
        clusters: [sshCluster],
        ...endpointFormTables,
      },
      custom: endpointFormCustom,
    },
    ready: "Review configuration",
  },
  {
    id: "endpoint-create-catalog",
    route: `/${VISUAL_WORKSPACE}/endpoints/create?model_catalog=${recipeCatalog.id}`,
    data: {
      tables: {
        ...endpointFormTables,
        engines: catalogEngines,
        model_catalogs: [recipeCatalog],
        model_registries: [measuredRegistry],
        clusters: [gpuCluster],
      },
      custom: {
        [`workspaces/${VISUAL_WORKSPACE}/model_registries/${measuredRegistry.metadata.name}/models`]:
          [],
      },
    },
    ready: "fp8",
  },

  apiKey("used", usedApiKey, "CI pipeline"),
  apiKey("unused", unusedApiKey, "Total Tokens"),
  {
    id: "api-key-list",
    route: `/${VISUAL_WORKSPACE}/api-keys`,
    data: {
      tables: { api_keys: [usedApiKey, unusedApiKey, blankDescriptionApiKey] },
      rpc: {
        list_api_key_projects: [],
        list_invokable_models: [],
        ...apiKeyListRpc,
      },
    },
    ready: "Batch jobs",
  },
  externalEndpoint("routed", routedExternalEndpoint, "show"),
  externalEndpoint("legacy", legacyExternalEndpoint, "show"),
  externalEndpoint(
    "no-phase",
    { ...routedExternalEndpoint, status: undefined },
    "show",
  ),
  externalEndpoint("edit", routedExternalEndpoint, "edit"),
  externalEndpoint("edit-legacy", legacyExternalEndpoint, "edit"),
  // The internal endpoint the first upstream references no longer exists.
  externalEndpoint("edit-deleted-ref", routedExternalEndpoint, "edit", []),

  {
    id: "organization-departments",
    route: "/organization?department=eng-platform",
    data: {
      tables: {
        teams,
        org_units: orgUnits,
        org_unit_members: platformMembers,
        user_profiles: memberProfiles,
        group_policies: [platformPolicy],
        role_assignments: [],
      },
      rpc: {
        org_unit_subtree_members: platformSubtreeMembers,
        get_scope_subject_policies: platformSubjects,
        get_group_token_pools: [platformPool],
        get_user_group_policy: averyPolicy,
      },
    },
    ready: MEMBERS_READY,
  },
  organizationTeam("manual", researchTeam, {
    policy: researchPolicy,
    pool: researchPool,
    assignments: [...researchAssignments, researchTeamAdminAssignment],
  }),
  organizationTeam("project", pilotTeam, {
    policy: pilotPolicy,
    pool: pilotPool,
  }),
  organizationTeam("synced", sreTeam, {}),
  organizationTeam("app-stored", researchTeam, {
    policy: researchPolicy,
    pool: researchPool,
    assignments: researchAssignments,
    appPermissions: storedAppPermissions,
  }),
  organizationTeam("app-none", pilotTeam, {
    policy: pilotPolicy,
    pool: pilotPool,
    appPermissions: emptyAppPermissions,
  }),
  {
    id: "user-organization-access",
    route: `/user-profiles/show/${averyProfile.metadata.name}`,
    data: userAccessData([]),
    // The department path needs the membership and the department tree.
    ready: "Engineering / Platform",
  },
  {
    id: "user-role-assignments",
    route: `/user-profiles/show/${averyProfile.metadata.name}`,
    data: userAccessData(averyEffectiveAssignments),
    // A policy name shows once the effective assignments have loaded.
    ready: averyEffectiveAssignments[0].name,
  },

  {
    id: "role-assignment-list",
    route: "/role-assignments",
    data: roleAssignmentData(roleAssignments),
    ready: roleAssignments[roleAssignments.length - 1].metadata.name,
  },
  roleAssignmentShow("protected", adminGlobalAssignment),
  roleAssignmentShow("workspace", blakeWorkspaceAssignment),
  roleAssignmentShow("department", platformSubtreeAssignment),
  roleAssignmentShow("team", researchTeamAdminAssignment),
  {
    id: "role-assignment-create",
    route: "/role-assignments/create",
    data: roleAssignmentData([]),
    ready: FORM_READY,
  },
  {
    // Started from a Team's Policies section: the Team is the subject.
    id: "role-assignment-create-team",
    route: `/role-assignments/create?team=${researchTeam.metadata.name}`,
    data: roleAssignmentData([]),
    ready: FORM_READY,
  },
  {
    // Role assignment granted on a department only: a delegated administrator.
    id: "role-assignment-create-delegated",
    route: "/role-assignments/create",
    data: { ...roleAssignmentData([]), rpc: { has_permission: false } },
    ready: FORM_READY,
  },
  // The picked user, Team or department shows once the options have loaded.
  roleAssignmentEdit("user", blakeWorkspaceAssignment, "blake"),
  roleAssignmentEdit(
    "department",
    platformSubtreeAssignment,
    "Engineering / Platform",
  ),
  roleAssignmentEdit("team", researchTeamAdminAssignment, "Research Lab"),

  {
    id: "model-registry-list",
    route: `/${VISUAL_WORKSPACE}/model-registries`,
    data: { tables: { model_registries: modelRegistries } },
    ready: unreachableRegistry.metadata.name,
  },
  {
    id: "model-registry-show",
    route: `/${VISUAL_WORKSPACE}/model-registries/show/${measuredRegistry.metadata.name}`,
    data: measuredRegistryData,
    // A model name shows once the models sub-API has answered.
    ready: "embed-model",
  },
  {
    id: "model-registry-show-public",
    route: `/${VISUAL_WORKSPACE}/model-registries/show/${publicRegistry.metadata.name}`,
    data: {
      tables: { model_registries: [publicRegistry] },
      custom: {
        [PUBLIC_MODELS]: publicRegistryModels,
        [`${PUBLIC_MODELS}/tiny-chat?version=main`]: tinyChatMain,
      },
      errors: {
        [`GET ${PUBLIC_MODELS}/tiny-chat/readme`]: {
          status: 400,
          body: { message: "no model cards", reason: "not_supported" },
        },
      },
    },
    ready: "tiny-chat",
  },
  {
    id: "model-registry-show-unreachable",
    route: `/${VISUAL_WORKSPACE}/model-registries/show/${unreachableRegistry.metadata.name}`,
    data: { tables: { model_registries: [unreachableRegistry] } },
    ready: unreachableRegistry.status?.error_message ?? "",
  },

  {
    id: "model-catalog-list",
    route: `/${VISUAL_WORKSPACE}/model-catalogs`,
    data: {
      tables: { model_catalogs: modelCatalogs, engines: catalogEngines },
    },
    ready: modelCatalogs[modelCatalogs.length - 1].metadata.name,
  },
  modelCatalog("show-recipe", recipeCatalog, "show"),
  modelCatalog("show-plain", plainCatalog, "show"),
  modelCatalog("edit", recipeCatalog, "edit"),

  {
    id: "engine-list",
    route: `/${VISUAL_WORKSPACE}/engines`,
    data: { tables: { engines } },
    ready: vllmEngine.metadata.name,
  },
  engineShow("newest", vllmEngine),
  engineShow("picked", vllmEngine, "?version=v0.8.5"),
  engineShow("unknown-version", vllmEngine, "?version=v9.9.9"),
  engineShow("failed-single", failedEngine),
  engineShow("pending-bare", pendingEngine),
  engineShow("deleted", deletedEngine),

  modelUsage("keys", "scope=keys", [], "CI pipeline"),
  modelUsage("keys-detail", "scope=keys&tab=detail", [], "Endpoint type"),
  modelUsage(
    "keys-model",
    "scope=keys&tab=detail&model=gpt-4o-mini",
    [],
    "Endpoint type",
  ),
  modelUsage(
    "applications-detail",
    "scope=applications&tab=detail",
    applicationUsageRows,
    "report-bot",
  ),
  modelUsage(
    "user-detail",
    `user=${averyProfile.id}&userName=Avery%20Chen&tab=detail`,
    userUsageRows(averyProfile.id, "Avery Chen"),
    "Endpoint type",
  ),
  modelUsage(
    "platform-departments",
    "scope=platform&tab=breakdown",
    userUsageRows(averyProfile.id, "Avery Chen"),
    "No department",
  ),
  modelUsage(
    "unassigned",
    "scope=unassigned",
    userUsageRows(averyProfile.id, "Avery Chen"),
    "Total tokens",
  ),
  modelUsage(
    "unassigned-keys",
    "scope=unassigned&tab=apiKey",
    userUsageRows(averyProfile.id, "Avery Chen"),
    "CI pipeline",
  ),
  modelUsage(
    "unassigned-user",
    `scope=unassigned&user=${averyProfile.id}&userName=Avery%20Chen`,
    userUsageRows(averyProfile.id, "Avery Chen"),
    "CI pipeline",
  ),
  modelUsage("team", `team=${researchTeam.metadata.name}`, [], "Research Lab"),
  modelUsage(
    "scenario",
    `team=${pilotTeam.metadata.name}`,
    [],
    "Chatbot Pilot",
  ),
  {
    id: "log-sink-list",
    route: "/log-forwarding",
    data: { tables: { log_sinks: logSinks } },
    ready: pendingS3Sink.metadata.name,
  },
  // The test route is a POST; `errors` answers it with each outcome's status.
  ...(["ok", "refused", "forbidden"] as const).map(
    (outcome): Screen => ({
      ...logSink(`test-${outcome}`, healthySink),
      data: {
        ...record("log_sinks", healthySink),
        errors: {
          "POST log_sinks/test_connection": connectionTestAnswers[outcome],
        },
      },
    }),
  ),
  // has_permission false: the user reads prices without billing:manage.
  ...([false, true] as const).map(
    (manage): Screen => ({
      id: manage ? "billing-prices" : "billing-prices-readonly",
      route: `/${VISUAL_WORKSPACE}/billing/prices`,
      data: {
        rpc: {
          has_permission: manage,
          list_billing_targets: billingTargets,
          list_price_versions: billingVersions,
        },
      },
      ready: "glm-ep",
    }),
  ),
  // The cost page on its frozen today.
  ...(
    [
      ["billing-cost", "", costByDepartment, "R&D"],
      ["billing-cost-detail", "?tab=detail", costByDepartment, "openai-proxy"],
      ["billing-cost-empty", "", costEmpty, "No usage in the selected range"],
    ] as const
  ).map(
    ([id, search, summary, ready]): Screen => ({
      id,
      route: `/${VISUAL_WORKSPACE}/billing/cost${search}`,
      data: {
        rpc: {
          billing_today: "2026-06-01",
          get_readable_usage_teams: [],
          get_readable_usage_org_units: [],
        },
        custom: {
          "billing/cost": summary,
          "billing/cost/detail": costDetailPage,
        },
      },
      ready,
    }),
  ),
  {
    id: "alert-rules",
    route: "/alert-rules",
    data: {
      custom: {
        "alert-rules": [
          {
            name: "endpoint-unavailable",
            interval_seconds: 60,
            params: { failure_threshold: 3, timeout_seconds: 30 },
            alerts: [
              {
                alertname: "EndpointUnavailable",
                severity: "critical",
                labels: ["workspace", "endpoint"],
              },
              {
                alertname: "GatewayUnreachable",
                severity: "critical",
                labels: [],
              },
            ],
          },
        ],
      },
    },
    ready: "Endpoint Unavailable",
  },
  {
    id: "alert-receivers",
    route: "/alert-receivers",
    data: { tables: { alert_receivers: [onCallReceiver] } },
    ready: onCallReceiver.metadata.name,
  },
  {
    id: "alert-receiver-show",
    route: `/alert-receivers/show/${onCallReceiver.metadata.name}`,
    data: record("alert_receivers", onCallReceiver),
    ready: "On-call team",
  },
  {
    id: "alert-receiver-create",
    route: "/alert-receivers/create",
    data: { tables: { alert_receivers: [] } },
    ready: "Signing Secret",
  },
  {
    id: "alerts",
    route: `/${VISUAL_WORKSPACE}/alerts`,
    data: {
      tables: {
        alerts: [
          {
            id: 1,
            fingerprint: "a1b2c3d4e5f60718",
            workspace: "default",
            alertname: "EndpointUnavailable",
            labels: {
              workspace: "default",
              endpoint: "glm-ep",
              severity: "critical",
            },
            annotations: {
              reason: "probe_failed",
              failures: "3",
              last_error: "upstream returned 502",
            },
            state: "firing",
            starts_at: "2026-01-01T00:00:00Z",
            ends_at: "2026-01-01T01:00:00Z",
            last_received_at: "2026-01-01T00:30:00Z",
            stale_at: null,
            resolved_at: null,
            generator_url: "",
            source: "core:endpoint-unavailable",
          },
          {
            id: 2,
            fingerprint: "b1b2c3d4e5f60718",
            workspace: null,
            alertname: "GatewayUnreachable",
            labels: { severity: "critical" },
            annotations: {
              reason: "gateway_unreachable",
              failures: "3",
              last_error: "connection refused",
            },
            state: "firing",
            starts_at: "2026-01-01T00:00:00Z",
            ends_at: "2026-01-01T01:00:00Z",
            last_received_at: "2026-01-01T00:30:00Z",
            stale_at: null,
            resolved_at: null,
            generator_url: "",
            source: "core:endpoint-unavailable",
          },
        ],
      },
    },
    ready: "Endpoint Unavailable",
  },
];
