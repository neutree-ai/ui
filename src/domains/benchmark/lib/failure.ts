/** What each `status.reason` of a failed benchmark means and what to do. */
const FAILURE_TEXT: Record<string, string> = {
  InvalidTarget: "benchmarks.failure.invalidTarget",
  NotConfigured: "benchmarks.failure.notConfigured",
  DatasetUnavailable: "benchmarks.failure.datasetUnavailable",
  RequestsTooLong: "benchmarks.failure.requestsTooLong",
  EndpointUnreachable: "benchmarks.failure.endpointUnreachable",
  NoSuccessfulRequests: "benchmarks.failure.noSuccessfulRequests",
  ImageNotFound: "benchmarks.failure.imageNotFound",
  JobFailed: "benchmarks.failure.jobFailed",
};

export const failureTextKey = (reason: string | null | undefined): string =>
  (reason && FAILURE_TEXT[reason]) || "benchmarks.failure.unknown";
