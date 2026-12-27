/** What each `status.reason` of a failed dataset means and what to do. */
const FAILURE_TEXT: Record<string, string> = {
  InvalidSource: "datasets.failure.invalidSource",
  NotConfigured: "datasets.failure.notConfigured",
  NoMatchingRequests: "datasets.failure.noMatchingRequests",
  ContentTooLarge: "datasets.failure.contentTooLarge",
  ImageNotFound: "datasets.failure.imageNotFound",
  JobFailed: "datasets.failure.jobFailed",
};

export const failureTextKey = (reason: string | null | undefined): string =>
  (reason && FAILURE_TEXT[reason]) || "datasets.failure.unknown";
