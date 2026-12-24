import { phases } from "@/foundation/role/phases";

export const alertStatePhases = phases("alerts.states", {
  firing: "serious",
  stale: "notice",
  resolved: "neutral",
});
