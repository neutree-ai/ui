import {
  subjectPolicySource,
  tokenPoolSource,
} from "@/domains/group-policy/lib/subject-policy";
import type {
  GroupPolicyModel,
  UserGroupPolicy,
} from "@/domains/group-policy/types";

/**
 * The workspace the section reads: the picked one, else the first; null when
 * the caller sees none, "" while the list loads.
 */
export const modelAccessWorkspace = (
  picked: string,
  names: string[],
  loading: boolean,
): string | null =>
  !loading && names.length === 0 ? null : picked || names[0] || "";

/** The entries that apply in `workspace`; every entry when it is null. */
export const entriesInWorkspace = (
  entries: GroupPolicyModel[] | null,
  workspace: string | null,
) =>
  (entries ?? []).filter(
    (entry) =>
      workspace === null || !entry.workspace || entry.workspace === workspace,
  );

/** The merged lists of a user's policy; allowed null: no limit. */
export const mergedModelsView = (policy: UserGroupPolicy) => ({
  allowed: policy.allowed_models,
  denied: policy.denied_models ?? [],
});

/**
 * One row per policy on a user, its groups' then its own, with the entries
 * that apply in `workspace` and the hint key of an inactive or out-of-scope mark.
 */
export const userPolicyRows = (
  policy: UserGroupPolicy,
  workspace: string | null,
) => [
  ...policy.groups.map((group) => ({
    key: `${group.kind}/${group.name}`,
    testId: `group-${group.kind}-${group.name}`,
    source: tokenPoolSource(group),
    inactiveHint: group.active ? null : "group_policies.effective.inactiveHint",
    allowed: entriesInWorkspace(group.allowed_models, workspace),
    denied: entriesInWorkspace(group.denied_models, workspace),
  })),
  ...(policy.subject_policies ?? []).map((own) => ({
    key: own.name,
    testId: `own-${own.name}`,
    source: subjectPolicySource(own),
    inactiveHint: own.in_scope ? null : "group_policies.subject.notInScope",
    allowed: entriesInWorkspace(own.allowed_models, workspace),
    denied: entriesInWorkspace(own.denied_models, workspace),
  })),
];

/** Whether any group of the owner, or any in-scope policy of its own, applies. */
export const ownerPolicyApplies = (policy: UserGroupPolicy | undefined) =>
  !!policy &&
  (policy.groups.length > 0 ||
    (policy.subject_policies ?? []).some((own) => own.in_scope));
