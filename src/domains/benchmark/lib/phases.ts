import { phases } from "@/foundation/role/phases";

export const benchmarkPhases = phases("status.phases.benchmark", {
  Pending: "notice",
  Running: "outstanding",
  Succeeded: "positive",
  Failed: "serious",
  Cancelled: "neutral",
  Deleted: "neutral",
});
