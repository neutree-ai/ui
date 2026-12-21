/** A level counts towards the conclusion from this success rate on. */
export const MIN_SUCCESS_RATIO = 0.99;

/** The turning point reaches this part of the highest speed. */
export const NEAR_TOP_RATIO = 0.9;

/** P99 needs at least this many successful requests. */
export const MIN_P99_SAMPLES = 100;

/** Limits of `spec`, checked again by the API (10380). */
export const LIMITS = {
  levels: 10,
  concurrency: 500,
  requests: 5_000,
  totalRequests: 20_000,
  timeoutMinutes: 240,
} as const;
