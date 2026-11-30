import { describe, expect, it } from "vitest";
import type {
  IdentitySource,
  IdentitySourceSyncStatus,
} from "@/domains/identity-source/types";
import {
  lastSyncView,
  syncNowState,
  syncResultOf,
  syncSectionView,
} from "./identity-source-display-sync";

const REQUESTED = "2026-10-13T08:00:00Z";
const FINISHED = "2026-10-13T08:00:03Z";

const source = ({
  enabled = true,
  syncEnabled = true,
  requestedAt,
  lastSync,
  deleting = false,
}: {
  enabled?: boolean;
  syncEnabled?: boolean;
  requestedAt?: string;
  lastSync?: Partial<IdentitySourceSyncStatus>;
  deleting?: boolean;
} = {}): IdentitySource =>
  ({
    metadata: {
      name: "org-ldap",
      deletion_timestamp: deleting ? FINISHED : undefined,
    },
    spec: {
      type: "ldap",
      enabled,
      sync: { enabled: syncEnabled, interval: 600, requested_at: requestedAt },
    },
    status: lastSync ? { last_sync: { ok: true, ...lastSync } } : null,
  }) as IdentitySource;

describe("syncResultOf", () => {
  it.each([
    [{}, null],
    [{ lastSync: { started_at: REQUESTED } }, null],
    [{ lastSync: { finished_at: FINISHED } }, "ok"],
    [{ lastSync: { finished_at: FINISHED, ok: false } }, "failed"],
    [
      { requestedAt: REQUESTED, lastSync: { finished_at: FINISHED } },
      "pending",
    ],
  ] as const)("%j is %s", (options, result) => {
    expect(syncResultOf(source(options))).toBe(result);
  });
});

describe("lastSyncView", () => {
  it("is null before any sync", () => {
    expect(lastSyncView(source())).toBeNull();
  });

  it("gives the finish time of a finished sync, none while pending", () => {
    const lastSync = { finished_at: FINISHED };
    expect(lastSyncView(source({ lastSync }))).toEqual({
      result: "ok",
      finishedAt: FINISHED,
    });
    expect(lastSyncView(source({ lastSync, requestedAt: REQUESTED }))).toEqual({
      result: "pending",
      finishedAt: null,
    });
  });
});

describe("syncSectionView", () => {
  it.each([
    [{}, "identity_sources.values.on", "identity_sources.status.notSynced"],
    [
      { enabled: false },
      "identity_sources.values.paused",
      "identity_sources.status.notSynced",
    ],
    [
      { syncEnabled: false },
      "identity_sources.values.off",
      "identity_sources.status.syncOff",
    ],
    [
      { requestedAt: REQUESTED },
      "identity_sources.values.on",
      "identity_sources.status.syncWaiting",
    ],
  ])("%j says %s, and %s before a run", (options, stateKey, emptyKey) => {
    expect(syncSectionView(source(options))).toMatchObject({
      stateKey,
      emptyKey,
      run: null,
    });
  });

  it("states the schedule only while the sync runs", () => {
    expect(syncSectionView(source()).schedule).toEqual({
      key: "identity_sources.values.everyMinutes",
      count: 10,
    });
    expect(syncSectionView(source({ enabled: false })).schedule).toBeNull();
  });

  it("gives a started run's times, counts (missing as 0) and trimmed message", () => {
    const view = syncSectionView(
      source({
        requestedAt: REQUESTED,
        lastSync: {
          requested_at: REQUESTED,
          started_at: REQUESTED,
          last_success_time: FINISHED,
          message: "  ",
          created: 3,
        },
      }),
    );
    expect(view.lastSuccess).toBe(FINISHED);
    expect(view.run).toMatchObject({
      requestedAt: REQUESTED,
      startedAt: REQUESTED,
      finishedAt: null,
      message: null,
    });
    expect(view.run?.counts.slice(0, 2)).toEqual([
      { key: "created", value: 3 },
      { key: "updated", value: 0 },
    ]);
  });
});

describe("syncNowState", () => {
  it.each([
    [{}, true, "identity_sources.hints.syncNowDisabled"],
    [{ deleting: true }, false, "identity_sources.hints.syncNowDisabled"],
    [{ syncEnabled: false }, false, "identity_sources.hints.syncNowDisabled"],
    [{ enabled: false }, false, "identity_sources.hints.syncNowPaused"],
  ])("%j: available %s, hint %s", (options, available, hintKey) => {
    expect(syncNowState(source(options))).toMatchObject({ available, hintKey });
  });

  it("is pending while a request has not reported back", () => {
    expect(syncNowState(source({ requestedAt: REQUESTED })).pending).toBe(true);
  });
});
