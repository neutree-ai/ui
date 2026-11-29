import { VISUAL_WORKSPACE } from "@/foundation/testing/visual-fixtures";

// The rows below follow the get_usage_by_dimension and get_usage_by_group
// shapes in this kind's contract (the row types live with the RPC hooks).

/** The week the usage screens open on; it ends on the frozen day. */
export const USAGE_RANGE = { from: "2026-05-26", to: "2026-06-01" } as const;

const DAYS = [
  "2026-06-01",
  "2026-05-31",
  "2026-05-30",
  "2026-05-29",
  "2026-05-28",
  "2026-05-27",
  "2026-05-26",
];

const usageId = (serial: number) =>
  `00000000-0000-4000-8000-000000000${String(serial).padStart(3, "0")}`;

type Counts = {
  endpoint_type: string | null;
  endpoint_name: string;
  model_name: string | null;
  usage: number;
  prompt_tokens: number | null;
  completion_tokens: number | null;
};

const counts = (prompt: number, completion: number) => ({
  usage: prompt + completion,
  prompt_tokens: prompt,
  completion_tokens: completion,
});

const KEYS = [
  {
    api_key_id: usageId(201),
    api_key_name: "ci-pipeline",
    api_key_display_name: "CI pipeline",
    api_key_description: "Used by the nightly evaluation jobs",
  },
  {
    api_key_id: usageId(202),
    api_key_name: "batch-jobs",
    api_key_display_name: null,
    api_key_description: null,
  },
  {
    api_key_id: usageId(203),
    api_key_name: "support-assistant-production-traffic",
    api_key_display_name:
      "Customer support assistant production traffic (EU region)",
    api_key_description: null,
  },
  // A deleted key: its rows keep only the id.
  {
    api_key_id: "9f8e7d6c-5b4a-4321-8fed-cba987654321",
    api_key_name: null,
    api_key_display_name: null,
    api_key_description: null,
  },
];

const ENDPOINTS: Counts[] = [
  {
    endpoint_type: "endpoint",
    endpoint_name: "chat",
    model_name: "qwen2.5-7b-instruct",
    ...counts(0, 0),
  },
  {
    endpoint_type: "external-endpoint",
    endpoint_name: "openai-proxy",
    model_name: "gpt-4o-mini",
    ...counts(0, 0),
  },
];

/**
 * Two endpoints a day for each key over the week (56 rows, past one detail
 * page), with counts from a few to over a billion.
 */
const weeklyKeyRows = DAYS.flatMap((date, day) =>
  KEYS.flatMap((key, k) =>
    ENDPOINTS.map((endpoint, e) => {
      const prompt = (day + 1) * (k + 2) * (e + 3) * 1_377;
      return {
        date,
        ...key,
        ...endpoint,
        workspace: VISUAL_WORKSPACE,
        ...counts(prompt, Math.round(prompt / 3)),
      };
    }),
  ),
);

/** Key rows of the last day the generated week does not cover. */
const edgeKeyRows = [
  // A legacy row: no endpoint type and no prompt/completion split.
  {
    date: "2026-06-01",
    ...KEYS[1],
    endpoint_type: null,
    endpoint_name: "legacy-chat",
    model_name: "llama-3-8b",
    workspace: VISUAL_WORKSPACE,
    usage: 4_200,
    prompt_tokens: null,
    completion_tokens: null,
  },
  // No endpoint name and no model recorded.
  {
    date: "2026-06-01",
    ...KEYS[0],
    endpoint_type: "endpoint",
    endpoint_name: "",
    model_name: null,
    workspace: VISUAL_WORKSPACE,
    ...counts(0, 0),
  },
  // An unknown endpoint type and a very large count.
  {
    date: "2026-06-01",
    ...KEYS[2],
    endpoint_type: "batch",
    endpoint_name: "nightly-batch",
    model_name: "qwen2.5-72b-instruct",
    workspace: VISUAL_WORKSPACE,
    ...counts(1_234_567_890, 98_765_432),
  },
];

/** get_usage_by_dimension rows: every key reading of the screens. */
export const keyUsageRows = [...edgeKeyRows, ...weeklyKeyRows];

const groupRow = (
  date: string,
  kind: "User" | "ServiceAccount",
  name: string,
  displayName: string | null,
  endpoint: Counts,
  prompt: number,
  requests: number,
) => ({
  date,
  kind,
  name,
  display_name: displayName,
  workspace: VISUAL_WORKSPACE,
  ...endpoint,
  ...counts(prompt, Math.round(prompt / 4)),
  requests,
});

/**
 * get_usage_by_group User rows of one user over three days: two endpoints,
 * a row without endpoint name or model, and one with no tokens.
 */
export const userUsageRows = (id: string, name: string) => [
  groupRow("2026-06-01", "User", id, name, ENDPOINTS[0], 52_000, 140),
  groupRow("2026-06-01", "User", id, name, ENDPOINTS[1], 9_800_000, 2_310),
  groupRow(
    "2026-05-30",
    "User",
    id,
    name,
    { ...ENDPOINTS[0], endpoint_name: "", model_name: null },
    0,
    0,
  ),
  groupRow("2026-05-28", "User", id, name, ENDPOINTS[0], 730, 3),
];

/**
 * get_usage_by_group ServiceAccount rows: a named application, one without a
 * display name (shown by its id) and one with a large request count.
 */
export const applicationUsageRows = [
  groupRow(
    "2026-06-01",
    "ServiceAccount",
    usageId(301),
    "report-bot",
    ENDPOINTS[0],
    18_400,
    96,
  ),
  groupRow(
    "2026-05-31",
    "ServiceAccount",
    usageId(302),
    null,
    ENDPOINTS[1],
    2_750_000,
    1_048_576,
  ),
  groupRow(
    "2026-05-29",
    "ServiceAccount",
    usageId(303),
    "ticket-triage",
    { ...ENDPOINTS[1], endpoint_type: null },
    0,
    0,
  ),
];
