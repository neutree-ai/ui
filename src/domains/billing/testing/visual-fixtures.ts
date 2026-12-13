import { makePricedTarget, makeTarget, makeVersion } from "./billing-builders";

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
