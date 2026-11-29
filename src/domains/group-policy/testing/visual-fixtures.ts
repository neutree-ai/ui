import type {
  GroupPolicy,
  GroupPolicySpec,
  GroupTokenPool,
  ScopeSubjectPolicy,
  UserGroupPolicy,
} from "@/domains/group-policy/types";
import {
  fixtureMetadata,
  VISUAL_WORKSPACE,
} from "@/foundation/testing/visual-fixtures";

// Group and subject names match the organization and service-account fixtures.
const AVERY = "00000000-0000-4000-8000-000000000101";
const BLAKE = "00000000-0000-4000-8000-000000000102";
const REPORT_BOT = "00000000-0000-4000-8000-000000000301";
const RESETS_AT = "2026-07-01";

const policy = (id: number, name: string, spec: GroupPolicySpec) =>
  ({
    id,
    api_version: "v1",
    kind: "GroupPolicy",
    metadata: fixtureMetadata(name),
    spec,
  }) satisfies GroupPolicy;

/**
 * The research Team's policy: a model allowed in one workspace, one in every
 * workspace (blank), a denied model, and a monthly pool.
 */
export const researchPolicy = policy(1, "team-research", {
  subject_kind: "Team",
  subject_name: "research",
  allowed_models: [
    { model: "qwen-chat", workspace: VISUAL_WORKSPACE },
    { model: "bge-embed", workspace: "" },
  ],
  denied_models: [{ model: "gpt-x", workspace: VISUAL_WORKSPACE }],
  token_quota: { limit: 2_000_000, period: "monthly" },
});

/** The research Team's pool, used up. */
export const researchPool: GroupTokenPool = {
  kind: "Team",
  name: "research",
  display_name: "Research Lab",
  token_limit: 2_000_000,
  period: "monthly",
  used: 2_150_000,
  remaining: -150_000,
  resets_at: RESETS_AT,
};

/** A project's policy: an allow list in every workspace and a daily pool. */
export const pilotPolicy = policy(2, "team-chatbot-pilot", {
  subject_kind: "Team",
  subject_name: "chatbot-pilot",
  allowed_models: [{ model: "qwen-chat" }],
  denied_models: null,
  token_quota: { limit: 500_000, period: "daily" },
});

export const pilotPool: GroupTokenPool = {
  kind: "Team",
  name: "chatbot-pilot",
  display_name: "Chatbot Pilot",
  token_limit: 500_000,
  period: "daily",
  used: 120_000,
  remaining: 380_000,
  resets_at: "2026-06-02",
};

/** A department's policy: denied models only, and a weekly pool. */
export const platformPolicy = policy(3, "org-unit-eng-platform", {
  subject_kind: "OrgUnit",
  subject_name: "eng-platform",
  allowed_models: null,
  denied_models: [{ model: "gpt-x" }, { model: "llama-big", workspace: "" }],
  token_quota: { limit: 10_000_000, period: "weekly" },
});

export const platformPool: GroupTokenPool = {
  kind: "OrgUnit",
  name: "eng-platform",
  display_name: "Platform",
  token_limit: 10_000_000,
  period: "weekly",
  used: 3_250_000,
  remaining: 6_750_000,
  resets_at: "2026-06-08",
};

const subjectRow = (
  row: Pick<ScopeSubjectPolicy, "subject_kind" | "subject_name"> &
    Partial<ScopeSubjectPolicy>,
): ScopeSubjectPolicy => ({
  id: null,
  policy_name: null,
  allowed_models: null,
  denied_models: null,
  token_quota: null,
  pool: null,
  effective_remaining: null,
  ...row,
});

/**
 * The research Team's subjects: a user with own limits used up, a user
 * without any, and an application with an allow list.
 */
export const researchSubjects: ScopeSubjectPolicy[] = [
  subjectRow({
    subject_kind: "User",
    subject_name: AVERY,
    id: 11,
    policy_name: "research-avery",
    allowed_models: [{ model: "qwen-chat" }, { model: "bge-embed" }],
    token_quota: { limit: 100_000, period: "daily" },
    pool: { used: 100_000, remaining: 0, resets_at: "2026-06-02" },
    effective_remaining: 0,
  }),
  subjectRow({
    subject_kind: "User",
    subject_name: BLAKE,
    effective_remaining: 1_250_000,
  }),
  subjectRow({
    subject_kind: "ServiceAccount",
    subject_name: REPORT_BOT,
    id: 12,
    policy_name: "research-report-bot",
    allowed_models: [{ model: "qwen-chat" }],
    effective_remaining: 50_000,
  }),
];

/** Platform's subjects: one user with a quota, the rest without limits. */
export const platformSubjects: ScopeSubjectPolicy[] = [
  subjectRow({
    subject_kind: "User",
    subject_name: AVERY,
    id: 13,
    policy_name: "eng-platform-avery",
    token_quota: { limit: 1_000_000, period: "monthly" },
    pool: { used: 400_000, remaining: 600_000, resets_at: RESETS_AT },
    effective_remaining: 600_000,
  }),
];

/**
 * Avery's merged policy: an active Team, an inactive department and a Team
 * the caller cannot read; own limits set in a Team, set globally, and set
 * in a department the user left; group and own pools, one used up.
 */
export const averyPolicy: UserGroupPolicy = {
  allowed_models: ["bge-embed", "qwen-chat"],
  denied_models: ["gpt-x", "llama-big"],
  groups: [
    {
      kind: "Team",
      name: "research",
      display_name: "Research Lab",
      active: true,
      allowed_models: [
        ...(researchPolicy.spec.allowed_models ?? []),
        { model: "staging-only", workspace: "staging" },
      ],
      denied_models: researchPolicy.spec.denied_models,
      token_quota: researchPolicy.spec.token_quota,
    },
    {
      kind: "OrgUnit",
      name: "eng-platform",
      display_name: "Platform",
      active: false,
      allowed_models: null,
      denied_models: platformPolicy.spec.denied_models,
      token_quota: platformPolicy.spec.token_quota,
    },
    {
      kind: "Team",
      name: "corp-ldap-ffffffffffff",
      display_name: "Former Team",
      active: true,
      allowed_models: [{ model: "llama-small" }],
      denied_models: null,
    },
  ],
  subject_policies: [
    {
      name: "research-avery",
      subject_kind: "User",
      scope_kind: "Team",
      scope_name: "research",
      scope_display_name: "Research Lab",
      in_scope: true,
      allowed_models: [{ model: "qwen-chat" }, { model: "bge-embed" }],
      denied_models: null,
      token_quota: { limit: 100_000, period: "daily" },
    },
    {
      name: "global-avery",
      subject_kind: "User",
      scope_kind: null,
      scope_name: null,
      scope_display_name: null,
      in_scope: true,
      allowed_models: null,
      denied_models: [{ model: "staging-only", workspace: "staging" }],
      token_quota: null,
    },
    {
      name: "sales-avery",
      subject_kind: "User",
      scope_kind: "OrgUnit",
      scope_name: "sales",
      scope_display_name: "Sales",
      in_scope: false,
      allowed_models: [{ model: "qwen-chat", workspace: VISUAL_WORKSPACE }],
      denied_models: null,
      token_quota: null,
    },
  ],
  token_pools: [
    researchPool,
    platformPool,
    {
      kind: "User",
      name: AVERY,
      scope_kind: "Team",
      scope_name: "research",
      scope_display_name: "Research Lab",
      token_limit: 100_000,
      period: "daily",
      used: 100_000,
      remaining: 0,
      resets_at: "2026-06-02",
    },
  ],
};
