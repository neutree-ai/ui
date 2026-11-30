import type {
  GroupPolicySpec,
  PrincipalKind,
  ScopeSubjectPolicy,
} from "@/domains/group-policy/types";
import { isGroupKind } from "@/foundation/types/group-scope";

export const USER_POLICY_URL = "/rpc/get_user_group_policy";
export const SCOPE_POLICIES_URL = "/rpc/get_scope_subject_policies";
export const GROUP_POOLS_URL = "/rpc/get_group_token_pools";
/** Every read derived from group policies. */
const POLICY_READ_URLS = [GROUP_POOLS_URL, USER_POLICY_URL, SCOPE_POLICIES_URL];

// refine keys a custom query by its url and its payload, in a legacy and a
// new key shape; both serialize them as plain JSON fields.
const readsCustom = (
  key: readonly unknown[],
  url: string,
  payload: Record<string, unknown> = {},
) => {
  const text = JSON.stringify(key);
  return (
    text.includes(JSON.stringify(url)) &&
    Object.entries(payload).every(([field, value]) =>
      text.includes(`${JSON.stringify(field)}:${JSON.stringify(value)}`),
    )
  );
};

export type PolicyTarget = Pick<
  GroupPolicySpec,
  "subject_kind" | "subject_name" | "scope_kind" | "scope_name"
>;

/** Whether `target` is the policy of a Team or OrgUnit rather than of a principal. */
export const isGroupPolicyTarget = (target: PolicyTarget) =>
  isGroupKind(target.subject_kind);

/**
 * Whether a query reads what a write to `target` changes. A group policy
 * reaches every member, so every derived read; a user's or application's own
 * one only its merged policy and the scope it was set in.
 */
export const policyReadAffected =
  (target: PolicyTarget) => (key: readonly unknown[]) =>
    isGroupPolicyTarget(target)
      ? POLICY_READ_URLS.some((url) => readsCustom(key, url))
      : readsCustom(key, USER_POLICY_URL, { p_user_id: target.subject_name }) ||
        (!!target.scope_kind &&
          readsCustom(key, SCOPE_POLICIES_URL, {
            p_scope_kind: target.scope_kind,
            p_scope_name: target.scope_name,
          }));

export const subjectKey = (kind: PrincipalKind, id: string) => `${kind}/${id}`;

/** A scope's subject rows by subjectKey. */
export const indexScopeSubjects = (rows: ScopeSubjectPolicy[]) =>
  new Map(
    rows.map((row) => [subjectKey(row.subject_kind, row.subject_name), row]),
  );
