import {
  apiKeyListRpc,
  blankDescriptionApiKey,
  unusedApiKey,
  usedApiKey,
} from "../../src/domains/api-key/testing/visual-fixtures";
import {
  bareKubernetesCluster,
  clusterVersions,
  emptySshCluster,
  gpuCluster,
  kubernetesCluster,
  sshCluster,
  upgradingCluster,
} from "../../src/domains/cluster/testing/visual-fixtures";
import {
  chatEndpoint,
  endpointFormCustom,
  endpointFormTables,
  unversionedEngineEndpoint,
} from "../../src/domains/endpoint/testing/visual-fixtures";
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
  ldapSource,
  oidcSource,
  untestedOidcSource,
} from "../../src/domains/identity-source/testing/visual-fixtures";
import {
  activeLicense,
  expiredLicense,
  unlimitedLicense,
} from "../../src/domains/license/testing/visual-fixtures";
import {
  failingSink,
  healthySink,
  s3Sink,
} from "../../src/domains/log-sink/testing/visual-fixtures";
import {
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
import { researchAssignments } from "../../src/domains/role-assignment/testing/visual-fixtures";
import {
  defaultAppPermissions,
  disabledApp,
  reportBot,
} from "../../src/domains/service-account/testing/visual-fixtures";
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
): Screen => ({
  id: `external-endpoint-${id}`,
  route: `/${VISUAL_WORKSPACE}/external-endpoints/${page}/${row.metadata.name}`,
  data: {
    tables: { external_endpoints: [row], endpoints: [chatEndpoint] },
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
  extra: { policy?: unknown; pool?: unknown; assignments?: unknown[] },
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
    },
    rpc: {
      get_scope_subject_policies: researchSubjects,
      get_group_token_pools: extra.pool ? [extra.pool] : [],
      get_user_group_policy: averyPolicy,
      get_team_application_permissions: [defaultAppPermissions],
    },
  },
  ready: MEMBERS_READY,
});

/** Every page the visual diff screenshots; add one entry per screen. */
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

  cluster("ssh", sshCluster),
  cluster("ssh-empty", emptySshCluster),
  cluster("kubernetes", kubernetesCluster),
  cluster("kubernetes-bare", bareKubernetesCluster),
  {
    id: "cluster-gpu",
    route: `/${VISUAL_WORKSPACE}/clusters/show/${gpuCluster.metadata.name}`,
    data: { ...record("clusters", gpuCluster), custom: clusterVersions },
    ready: gpuCluster.metadata.name,
  },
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
    id: "endpoint-engine-unversioned",
    route: `/${VISUAL_WORKSPACE}/endpoints/show/${unversionedEngineEndpoint.metadata.name}`,
    data: record("endpoints", unversionedEngineEndpoint),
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
  externalEndpoint("edit", routedExternalEndpoint, "edit"),
  externalEndpoint("edit-legacy", legacyExternalEndpoint, "edit"),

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
    assignments: researchAssignments,
  }),
  organizationTeam("project", pilotTeam, {
    policy: pilotPolicy,
    pool: pilotPool,
  }),
  organizationTeam("synced", sreTeam, {}),
  {
    id: "user-organization-access",
    route: `/user-profiles/show/${averyProfile.metadata.name}`,
    data: {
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
        get_user_effective_role_assignments: [],
      },
    },
    // The department path needs the membership and the department tree.
    ready: "Engineering / Platform",
  },
];
