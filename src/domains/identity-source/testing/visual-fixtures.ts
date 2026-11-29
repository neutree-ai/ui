import type { IdentitySource } from "@/domains/identity-source/types";
import { fixtureMetadata } from "@/foundation/testing/visual-fixtures";

/** A connected OIDC source with several scopes and a passing test. */
export const oidcSource: IdentitySource = {
  id: 1,
  api_version: "v1",
  kind: "IdentitySource",
  metadata: fixtureMetadata("corp-sso", { display_name: "Corporate SSO" }),
  spec: {
    type: "oidc",
    enabled: true,
    oidc: {
      issuer: "https://idp.example.com/realms/main",
      client_id: "neutree-ui",
      scopes: ["openid", "profile", "email", "groups"],
      redirect_url: "https://neutree.example.com/callback",
      claims: { username: "preferred_username", email: "email" },
      allowed_redirects: ["https://neutree.example.com/"],
    },
  },
  status: {
    phase: "Connected",
    last_transition_time: "2026-05-30T10:00:00Z",
    last_connection_test: {
      time: "2026-06-01T11:00:00Z",
      ok: true,
      message: "discovery document fetched",
    },
  },
};

/** An LDAP source with a whitespace display name, empty optional fields and a failed untimed test. */
export const ldapSource: IdentitySource = {
  id: 2,
  api_version: "v1",
  kind: "IdentitySource",
  metadata: fixtureMetadata("office-ldap", { display_name: "   " }),
  spec: {
    type: "ldap",
    enabled: false,
    ldap: {
      url: "ldaps://ldap.example.com:636",
      start_tls: null,
      ca_cert: null,
      timeout: null,
      bind_dn: "cn=reader,dc=example,dc=com",
      user_base_dn: "ou=people,dc=example,dc=com",
      user_filter: "(uid=%s)",
      attributes: null,
    },
    sync: { enabled: false, interval: null },
  },
  status: {
    phase: "Failed",
    error_message: "bind failed",
    last_transition_time: "2026-05-31T22:00:00Z",
    last_connection_test: { ok: false, message: "LDAP Result Code 49" },
  },
};

/** A source nobody has tested yet. */
export const untestedOidcSource: IdentitySource = {
  ...oidcSource,
  id: 3,
  metadata: fixtureMetadata("staging-sso"),
  spec: {
    ...oidcSource.spec,
    oidc: oidcSource.spec.oidc && { ...oidcSource.spec.oidc, scopes: null },
  },
  status: { phase: "Pending", last_transition_time: "2026-06-01T10:00:00Z" },
};

const ldapSpec = (
  sync: NonNullable<IdentitySource["spec"]["sync"]>,
  enabled = true,
): IdentitySource["spec"] => ({
  type: "ldap",
  enabled,
  ldap: {
    url: "ldap://ldap.example.com:389",
    start_tls: true,
    ca_cert: null,
    insecure_skip_verify: false,
    timeout: 10,
    bind_dn: "cn=reader,dc=example,dc=com",
    user_base_dn: "ou=people,dc=example,dc=com",
    user_filter: "(&(objectClass=person)(uid={username}))",
    attributes: null,
    sync: {
      org_unit_base_dn: "ou=departments,dc=example,dc=com",
      group_base_dn: "ou=groups,dc=example,dc=com",
    },
  },
  sync,
});

const connected = {
  phase: "Connected",
  last_transition_time: "2026-05-30T10:00:00Z",
  last_connection_test: { time: "2026-06-01T11:00:00Z", ok: true },
} as const;

/** An LDAP source whose last sync succeeded with writes of every kind. */
export const syncedLdapSource: IdentitySource = {
  id: 4,
  api_version: "v1",
  kind: "IdentitySource",
  metadata: fixtureMetadata("hq-ldap", { display_name: "HQ Directory" }),
  spec: ldapSpec({
    enabled: true,
    interval: 7200,
    requested_at: "2026-06-01T09:00:00Z",
  }),
  status: {
    ...connected,
    last_sync: {
      requested_at: "2026-06-01T09:00:00Z",
      started_at: "2026-06-01T11:30:00Z",
      finished_at: "2026-06-01T11:30:42Z",
      ok: true,
      message: "synced 12 departments, 8 teams and 240 users",
      last_success_time: "2026-06-01T11:30:42Z",
      created: 14,
      updated: 3,
      reactivated: 1,
      deactivated: 2,
      memberships: 37,
      pending: 0,
    },
  },
};

/** An LDAP source with sync on that has never synced. */
export const unsyncedLdapSource: IdentitySource = {
  ...syncedLdapSource,
  id: 5,
  metadata: fixtureMetadata("branch-ldap"),
  spec: ldapSpec({ enabled: true, interval: 90 }),
  status: connected,
};

/** A sync request that has not reported back, after an earlier run. */
export const syncingLdapSource: IdentitySource = {
  ...syncedLdapSource,
  id: 6,
  metadata: fixtureMetadata("lab-ldap"),
  spec: ldapSpec({
    enabled: true,
    interval: 600,
    requested_at: "2026-06-01T11:59:00Z",
  }),
};

/** An LDAP source whose last sync failed part-way, with no message on a count. */
export const failedSyncLdapSource: IdentitySource = {
  ...syncedLdapSource,
  id: 7,
  metadata: fixtureMetadata("west-ldap"),
  spec: ldapSpec({ enabled: true, interval: null }),
  status: {
    ...connected,
    last_sync: {
      started_at: "2026-06-01T11:00:00Z",
      finished_at: "2026-06-01T11:00:05Z",
      ok: false,
      message: "  ldap: search ou=groups: connection reset by peer\n",
      last_success_time: "2026-05-31T11:00:04Z",
      created: 2,
      updated: null,
      pending: 9,
    },
  },
};

/** A disabled source with sync on: the sync is paused. */
export const pausedLdapSource: IdentitySource = {
  ...syncedLdapSource,
  id: 8,
  metadata: fixtureMetadata("old-ldap", { display_name: "Legacy Directory" }),
  spec: { ...syncedLdapSource.spec, enabled: false },
};

/** A source being deleted: its switch and sync are locked. */
export const deletingLdapSource: IdentitySource = {
  ...syncedLdapSource,
  id: 9,
  metadata: fixtureMetadata("retired-ldap", {
    deletion_timestamp: "2026-06-01T11:58:00Z",
  }),
  status: {
    ...syncedLdapSource.status,
    phase: "Deleted",
    error_message: "deleting",
    last_connection_test: {
      time: "2026-06-01T11:00:00Z",
      ok: true,
      message: "bind ok",
    },
  },
};

/** Every source, for the list. */
export const identitySources: IdentitySource[] = [
  oidcSource,
  ldapSource,
  untestedOidcSource,
  syncedLdapSource,
  unsyncedLdapSource,
  syncingLdapSource,
  failedSyncLdapSource,
  pausedLdapSource,
  deletingLdapSource,
];
