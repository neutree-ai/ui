import { tokenPoolSource } from "@/domains/group-policy/lib/subject-policy";
import type {
  GroupTokenPool,
  GroupTokenQuota,
  ScopeSubjectPolicy,
} from "@/domains/group-policy/types";
import {
  formatQuotaResetsAt,
  formatTokenQuota,
} from "@/foundation/token-quota/token-quota";
import type { LabeledScope } from "@/foundation/types/group-scope";

type PoolUsage = Pick<GroupTokenPool, "used" | "remaining" | "resets_at">;

/** What is left, clamped to zero, and whether nothing is left. */
const remainingView = (remaining: number) => ({
  remaining: formatTokenQuota(Math.max(remaining, 0)),
  exhausted: remaining <= 0,
});

/** The formatted limit and period of a quota and, when read, its usage. */
export const tokenPoolView = (
  quota: GroupTokenQuota,
  pool?: PoolUsage | null,
) => ({
  limit: formatTokenQuota(quota.limit),
  period: quota.period,
  usage: pool
    ? {
        used: formatTokenQuota(pool.used),
        resetsAt: formatQuotaResetsAt(pool.resets_at),
        ...remainingView(pool.remaining),
      }
    : null,
});

/**
 * One row per pool on a subject: its source, quota and usage, and whether it
 * is the subject's own pool in `scope`.
 */
export const tokenPoolRows = (
  pools: GroupTokenPool[] | undefined,
  scope?: Pick<LabeledScope, "kind" | "name">,
) =>
  (pools ?? []).map((pool) => {
    const source = tokenPoolSource(pool);
    return {
      key: `${pool.kind}/${pool.name}/${pool.scope_kind ?? ""}/${pool.scope_name ?? ""}`,
      testId: `${pool.kind}-${pool.scope_name ?? pool.name}`,
      source,
      quota: { limit: pool.token_limit, period: pool.period },
      pool,
      thisScope:
        !!scope &&
        source.owner === "subject" &&
        source.scopeKind === scope.kind &&
        source.scopeName === scope.name,
    };
  });

/** A subject's row in a scope: its policy id, allowed models and what is left in effect. */
export const subjectQuotaView = (row: ScopeSubjectPolicy | undefined) => ({
  id: row?.id ?? null,
  allowedCount: row?.allowed_models?.length ?? 0,
  allowedNames: row?.allowed_models?.map((entry) => entry.model).join(", "),
  effective:
    row?.effective_remaining == null
      ? null
      : remainingView(row.effective_remaining),
});
