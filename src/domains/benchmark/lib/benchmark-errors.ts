import {
  getApiErrorCode,
  getApiErrorHint,
} from "@/foundation/scene/api-error-code";

/** Create errors that have a text of their own, by code. */
export const BENCHMARK_CREATE_ERRORS = {
  "10380": "benchmarks.errors.invalidSpec",
  "10381": "benchmarks.errors.endpointUnavailable",
  "10382": "benchmarks.errors.modelForbidden",
  "10383": "benchmarks.errors.datasetUnavailable",
  "10384": "benchmarks.errors.alreadyRunning",
  "42501": "benchmarks.errors.createForbidden",
} as const;

export const hasOwnText = (error: unknown): boolean =>
  (getApiErrorCode(error) ?? "") in BENCHMARK_CREATE_ERRORS;

/** The benchmark that keeps the endpoint busy, when that is the error. */
export const runningBenchmark = (error: unknown): string | null =>
  getApiErrorCode(error) === "10384" ? getApiErrorHint(error) || null : null;

/** The field an invalid spec is refused for, as the server names it. */
export const invalidField = (error: unknown): string | null =>
  getApiErrorCode(error) === "10380" ? getApiErrorHint(error) || null : null;
