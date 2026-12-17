import type { TFunction } from "i18next";
import type {
  IdentitySource,
  IdentitySourceStatus,
} from "@/domains/identity-source/types";
import { displayName } from "@/foundation/role/display-name";

/** A list row: the display name rule and the translated type, null without one. */
export const identitySourceRowView = (
  record: IdentitySource,
  t: TFunction,
) => ({
  displayName: displayName(record.metadata),
  type: record.spec?.type
    ? t(`identity_sources.types.${record.spec.type}`)
    : null,
});

/** The settings the show page lists: only the chosen protocol's, and only LDAP syncs. */
export const identitySourceSettings = ({ spec }: IdentitySource) => ({
  ldap: spec.type === "ldap" ? (spec.ldap ?? null) : null,
  oidc: spec.type === "oidc" ? (spec.oidc ?? null) : null,
  syncs: spec.type === "ldap",
});

/**
 * The status chip, null before the controller writes a phase. Its hover shows
 * the error, the last test, and the test's message unless it repeats the error.
 */
export const identitySourceStatusView = (
  status?: IdentitySourceStatus | null,
) => {
  const phase = status?.phase;
  if (!phase) return null;
  const test = status.last_connection_test;
  const errorMessage = status.error_message?.trim() || null;
  const testMessage = test?.message?.trim() || null;
  return {
    phase,
    errorMessage,
    test: test?.time ? { time: test.time, ok: test.ok === true } : null,
    testMessage: testMessage !== errorMessage ? testMessage : null,
  };
};

/** The enable switch: on only when enabled is true; a pending delete locks it. */
export const enabledSwitchState = (record: IdentitySource) => ({
  name: record.metadata.name,
  checked: record.spec?.enabled === true,
  locked: !!record.metadata.deletion_timestamp,
});

/**
 * The update that turns a source on or off. The whole spec goes back because
 * PostgREST replaces the composite; its secrets read as null, and a null
 * secret keeps the stored one.
 */
export const enabledToggleValues = (
  record: IdentitySource,
  enabled: boolean,
) => ({
  spec: { ...record.spec, enabled },
});
