import { logSinkDeleteConfirmation } from "@/domains/log-sink/lib/log-sink-display";
import type { LogSink } from "@/domains/log-sink/types";
import { useTranslation } from "@/foundation/lib/i18n";

/** The sink's delete confirmation, with the impact stated. */
export const useLogSinkDeleteConfirmation = () => {
  const { t } = useTranslation();
  return (sink: LogSink) =>
    logSinkDeleteConfirmation(sink, t("log_sinks.delete.description"));
};
