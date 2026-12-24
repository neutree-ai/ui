import { phases } from "@/foundation/role/phases";

export const alertReceiverPhases = phases("status.phases.alertReceiver", {
  Ready: "positive",
  Failed: "serious",
  Pending: "notice",
  Disabled: "neutral",
  Deleted: "neutral",
});
