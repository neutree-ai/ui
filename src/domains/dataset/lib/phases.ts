import { phases } from "@/foundation/role/phases";

export const datasetPhases = phases("status.phases.dataset", {
  Pending: "notice",
  Building: "outstanding",
  Ready: "positive",
  Failed: "serious",
  Cancelled: "neutral",
  Deleted: "neutral",
});
