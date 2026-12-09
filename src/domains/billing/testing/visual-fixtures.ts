import {
  makeCostDetailRow,
  makeCostRow,
  makeCostSummary,
  makeCostTotals,
  makePricedTarget,
  makeTarget,
  makeVersion,
} from "./billing-builders";

/** One target per status, plus a split price with kv-cache. */
export const billingTargets = [
  makePricedTarget({
    endpoint_name: "qwen-ep",
    model: "qwen3-32b",
    effective_from: "2026-05-01",
  }),
  makePricedTarget({
    endpoint_type: "external-endpoint",
    endpoint_name: "openai-proxy",
    model: "gpt-4o-mini",
    currency: "USD",
    mode: "split",
    unified: null,
    input: 0.15,
    output: 0.6,
    cache_read: 0.075,
    effective_from: "2026-05-01",
  }),
  makeTarget({ endpoint_name: "glm-ep", model: "glm-4.6" }),
  makeTarget({
    endpoint_name: "llama-ep",
    model: "llama-3.1-8b",
    enabled: false,
    status: "not_metered",
  }),
];

export const billingVersions = [
  makeVersion({
    version: 3,
    effective_from: "2026-07-01",
    enabled: false,
    currency: null,
    mode: null,
    unified: null,
    current: false,
    created_at: "2026-05-30T10:00:00Z",
  }),
  makeVersion({
    version: 2,
    unified: 2,
    effective_from: "2026-05-01",
    created_at: "2026-04-28T08:00:00Z",
  }),
  makeVersion({
    version: 1,
    unified: 1.5,
    effective_from: "2026-03-01",
    current: false,
    created_at: "2026-03-01T08:00:00Z",
  }),
];

const RANGE = { from: "2026-05-03", to: "2026-06-01" };

/** CNY and USD, a sub-cent amount, unpriced and not-metered usage, degraded rows. */
const costByModel = makeCostSummary({
  ...RANGE,
  total: makeCostTotals({
    amounts: { CNY: "1284.36000000", USD: "12.50432100" },
    tokens: 742_500_000,
    priced_tokens: 690_000_000,
    unpriced_tokens: 42_000_000,
    not_metered_tokens: 10_500_000,
    degraded_rows: 3,
    ledger_rows: 1_240,
  }),
  rows: [
    makeCostRow("qwen3-32b", {
      label: "qwen3-32b",
      amounts: { CNY: "1284.35800000" },
      tokens: 642_179_000,
      priced_tokens: 642_179_000,
      ledger_rows: 980,
    }),
    makeCostRow("gpt-4o-mini", {
      label: "gpt-4o-mini",
      amounts: { USD: "12.50432100" },
      tokens: 47_821_000,
      priced_tokens: 47_821_000,
      degraded_rows: 3,
      ledger_rows: 150,
    }),
    makeCostRow("glm-4.6", {
      label: "glm-4.6",
      tokens: 42_000_000,
      unpriced_tokens: 42_000_000,
      ledger_rows: 70,
    }),
    makeCostRow("llama-3.1-8b", {
      label: "llama-3.1-8b",
      tokens: 10_500_000,
      not_metered_tokens: 10_500_000,
      ledger_rows: 38,
    }),
    makeCostRow("embed-small", {
      label: "embed-small",
      amounts: { CNY: "0.00200000" },
      tokens: 1_000,
      priced_tokens: 1_000,
      ledger_rows: 2,
    }),
  ],
});

/** The platform split by department, with a daily trend per currency. */
export const costByDepartment = makeCostSummary({
  ...RANGE,
  dimension: "breakdown",
  total: costByModel.total,
  rows: [
    makeCostRow("unit:rd", {
      label: "R&D",
      amounts: { CNY: "803.20000000", USD: "12.50432100" },
      tokens: 449_421_000,
      priced_tokens: 449_421_000,
      ledger_rows: 758,
    }),
    makeCostRow("unit:sales", {
      label: "Sales",
      amounts: { CNY: "381.16000000" },
      tokens: 240_579_000,
      priced_tokens: 240_579_000,
      ledger_rows: 372,
    }),
    makeCostRow("_app", {
      amounts: { CNY: "100.00000000" },
      tokens: 52_500_000,
      unpriced_tokens: 42_000_000,
      not_metered_tokens: 10_500_000,
      ledger_rows: 110,
    }),
  ],
  trend: [
    {
      currency: "CNY",
      series: [
        {
          key: "unit:rd",
          label: "R&D",
          amount: "803.20000000",
          days: { "2026-05-30": "380.20000000", "2026-06-01": "423" },
        },
        {
          key: "unit:sales",
          label: "Sales",
          amount: "381.16000000",
          days: { "2026-05-29": "181.16000000", "2026-05-31": "200" },
        },
        {
          key: "_app",
          amount: "100.00000000",
          days: { "2026-05-30": "100" },
        },
      ],
    },
    {
      currency: "USD",
      series: [
        {
          key: "unit:rd",
          label: "R&D",
          amount: "12.50432100",
          days: { "2026-05-30": "12.50432100" },
        },
      ],
    },
  ],
});

/** No usage in the range; the ledger's last day is earlier. */
export const costEmpty = makeCostSummary({
  ...RANGE,
  last_usage_date: "2026-04-18",
});

/** The first detail page: a split price with cache, a degraded day, unpriced and not metered. */
export const costDetailPage = {
  ...RANGE,
  workspace: "default",
  dimension: "consumer",
  within_dim: "",
  within_key: "",
  total: costByModel.total,
  last_usage_date: null,
  next_cursor: "page-2",
  rows: [
    makeCostDetailRow({
      date: "2026-05-30",
      endpoint_name: "qwen-ep",
      model: "qwen3-32b",
      dim_key: "user:u1",
      dim_label: "Alice",
      ledger_rows: 32,
      total_tokens: 21_400_000,
      input_tokens: 12_800_000,
      output_tokens: 8_600_000,
      amount: "42.80000000",
    }),
    makeCostDetailRow({
      date: "2026-05-30",
      endpoint_type: "external-endpoint",
      endpoint_name: "openai-proxy",
      model: "gpt-4o-mini",
      dim_key: "user:u1",
      dim_label: "Alice",
      ledger_rows: 6,
      degraded_rows: 1,
      total_tokens: 1_600_000,
      input_tokens: 900_000,
      cache_tokens: 300_000,
      output_tokens: 400_000,
      price: {
        version: 2,
        mode: "split",
        currency: "USD",
        input: "0.15",
        output: "0.6",
        cache_read: "0.075",
        effective_from: "2026-05-01",
      },
      input_amount: "0.13500000",
      cache_amount: "0.02250000",
      output_amount: "0.24000000",
      amount: "0.39750000",
    }),
    makeCostDetailRow({
      date: "2026-05-30",
      endpoint_name: "embed-ep",
      model: "embed-small",
      dim_key: "user:u1",
      dim_label: "Alice",
      total_tokens: 1_000,
      input_tokens: 1_000,
      output_tokens: 0,
      amount: "0.00200000",
    }),
    makeCostDetailRow({
      date: "2026-05-30",
      endpoint_name: "glm-ep",
      model: "glm-4.6",
      dim_key: "user:u1",
      dim_label: "Alice",
      status: "unpriced",
      price: undefined,
      amount: undefined,
    }),
    makeCostDetailRow({
      date: "2026-05-30",
      endpoint_name: "llama-ep",
      model: "llama-3.1-8b",
      dim_key: "user:u1",
      dim_label: "Alice",
      status: "not_metered",
      price: undefined,
      amount: undefined,
    }),
  ],
};
