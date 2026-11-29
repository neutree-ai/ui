import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import type { IdentitySource } from "@/domains/identity-source/types";
import {
  enabledSwitchState,
  enabledToggleValues,
  identitySourceRowView,
  identitySourceSettings,
  identitySourceStatusView,
} from "./identity-source-display-show";

const t = ((key: string) => key) as TFunction;
const source = (
  spec: Partial<IdentitySource["spec"]> = {},
  metadata: Partial<IdentitySource["metadata"]> = {},
) =>
  ({
    metadata: { name: "corp", ...metadata },
    spec: { type: "ldap", enabled: true, ...spec },
  }) as IdentitySource;

describe("identitySourceRowView", () => {
  it("names a blank display name by its name and translates the type", () => {
    expect(
      identitySourceRowView(source({}, { display_name: "  " }), t),
    ).toEqual({ displayName: "corp", type: "identity_sources.types.ldap" });
  });

  it("shows a dash without a type", () => {
    expect(
      identitySourceRowView({ metadata: { name: "x" } } as IdentitySource, t)
        .type,
    ).toBe("-");
  });
});

it("lists only the chosen protocol's settings, and only LDAP syncs", () => {
  const ldap = { url: "ldap://x" } as IdentitySource["spec"]["ldap"];
  const oidc = { issuer: "https://x" } as IdentitySource["spec"]["oidc"];
  expect(identitySourceSettings(source({ ldap, oidc }))).toEqual({
    ldap,
    oidc: null,
    syncs: true,
  });
  expect(identitySourceSettings(source({ type: "oidc", ldap, oidc }))).toEqual({
    ldap: null,
    oidc,
    syncs: false,
  });
});

describe("identitySourceStatusView", () => {
  it("is null before a phase is written", () => {
    expect(identitySourceStatusView({ error_message: "x" })).toBeNull();
  });

  it("drops a test message that repeats the error, and an untimed test", () => {
    expect(
      identitySourceStatusView({
        phase: "Failed",
        error_message: " bind failed ",
        last_connection_test: { ok: false, message: "bind failed" },
      }),
    ).toEqual({
      phase: "Failed",
      errorMessage: "bind failed",
      test: null,
      testMessage: null,
    });
  });

  it("keeps a timed test and a message of its own", () => {
    expect(
      identitySourceStatusView({
        phase: "Connected",
        last_connection_test: { time: "t", ok: true, message: "ok" },
      }),
    ).toMatchObject({ test: { time: "t", ok: true }, testMessage: "ok" });
  });
});

it("checks the switch only when enabled is true and locks it while deleting", () => {
  expect(
    enabledSwitchState(
      source(
        { enabled: null as unknown as boolean },
        { deletion_timestamp: "t" },
      ),
    ),
  ).toEqual({ name: "corp", checked: false, locked: true });
});

it("sends the whole spec back with the new enabled value", () => {
  const record = source({ sync: { enabled: true } });
  expect(enabledToggleValues(record, false)).toEqual({
    spec: { type: "ldap", enabled: false, sync: { enabled: true } },
  });
});
