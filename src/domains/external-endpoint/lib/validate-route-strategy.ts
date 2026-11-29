import type { ModelRoute } from "../types";

export const INT32_MAX = 2147483647;
// Shared by inline feedback, save availability, and the submission guard.
// Concurrency limits are checked where the editor offers them: every strategy
// but weighted, where an empty or 0 limit means unlimited.
export function getRouteStrategyError(route: ModelRoute) {
  if (route.strategy === "weighted") {
    if (
      route.targets.some(
        ({ weight }) =>
          !Number.isInteger(weight) || (weight ?? 0) < 0 || (weight ?? 0) > 100,
      )
    )
      return "external_endpoints.messages.weightRequired";
    if (
      route.targets.reduce((sum, target) => sum + (target.weight ?? 0), 0) !==
      100
    )
      return "external_endpoints.messages.weightTotalInvalid";
  }
  if (
    route.strategy !== "weighted" &&
    route.targets.some(
      ({ max_inflight_requests: limit }) =>
        limit != null &&
        (!Number.isInteger(limit) || limit < 0 || limit > INT32_MAX),
    )
  )
    return "external_endpoints.messages.maxInflightRequestsInvalid";
  if (route.strategy === "priority") {
    const primary = route.targets.filter(
      (target) => (target.priority ?? 0) === 0,
    );
    if (!primary.length)
      return "external_endpoints.messages.primaryTargetRequired";
  }
}
