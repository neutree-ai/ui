import type {
  IdentitySource,
  IdentitySourceSyncStatus,
} from "@/domains/identity-source/types";
import {
  isSyncEnabled,
  isSyncPaused,
  isSyncRequestPending,
  syncIntervalLabel,
} from "./identity-source-sync";

export type SyncResult = "ok" | "failed" | "pending";

/** A pending request first, else the outcome of the last finished sync. */
export const syncResultOf = (record: IdentitySource): SyncResult | null => {
  if (isSyncRequestPending(record)) return "pending";
  const last = record.status?.last_sync;
  if (!last?.finished_at) return null;
  return last.ok ? "ok" : "failed";
};

/** The list's last-sync cell: the result, and when it finished unless still pending. */
export const lastSyncView = (record: IdentitySource) => {
  const result = syncResultOf(record);
  if (!result) return null;
  const finishedAt =
    result === "pending"
      ? null
      : (record.status?.last_sync?.finished_at ?? null);
  return { result, finishedAt };
};

const SYNC_COUNTS = [
  "created",
  "updated",
  "reactivated",
  "deactivated",
  "memberships",
  "pending",
] as const satisfies readonly (keyof IdentitySourceSyncStatus)[];

/**
 * The show page's sync section: the schedule, the last result and, once a
 * sync has started, its times, counts (missing as 0) and message; before that,
 * the empty-state key.
 */
export const syncSectionView = (record: IdentitySource) => {
  const enabled = isSyncEnabled(record);
  const paused = isSyncPaused(record);
  const last = record.status?.last_sync;
  const result = syncResultOf(record);
  return {
    paused,
    stateKey: enabled
      ? "identity_sources.values.on"
      : paused
        ? "identity_sources.values.paused"
        : "identity_sources.values.off",
    schedule: enabled ? syncIntervalLabel(record.spec.sync?.interval) : null,
    result,
    lastSuccess: last?.last_success_time ?? null,
    run: last?.started_at
      ? {
          // The latest manual request, not the one the last sync handled: a
          // scheduled sync carries over an old request time.
          requestedAt: record.spec.sync?.requested_at ?? null,
          startedAt: last.started_at,
          finishedAt: last.finished_at ?? null,
          counts: SYNC_COUNTS.map((key) => ({ key, value: last[key] ?? 0 })),
          message: last.message?.trim() || null,
        }
      : null,
    emptyKey:
      result === "pending"
        ? "identity_sources.status.syncWaiting"
        : enabled || paused
          ? "identity_sources.status.notSynced"
          : "identity_sources.status.syncOff",
  };
};

/**
 * Sync now: offered while the sync runs and the source is not being deleted;
 * the hint says why not, and a pending request spins it.
 */
export const syncNowState = (record: IdentitySource) => ({
  available: isSyncEnabled(record) && !record.metadata.deletion_timestamp,
  pending: isSyncRequestPending(record),
  hintKey: isSyncPaused(record)
    ? "identity_sources.hints.syncNowPaused"
    : "identity_sources.hints.syncNowDisabled",
});
