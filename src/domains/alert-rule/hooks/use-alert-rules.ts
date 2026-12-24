import { useCustom } from "@refinedev/core";
import { ALERT_RULES_PATH } from "@/domains/alert-rule/lib/alert-rule";
import type { AlertRule } from "@/domains/alert-rule/types";

const NO_RULES: AlertRule[] = [];

/** The rules built into neutree-core. They change only with a new release. */
export const useAlertRules = () => {
  const { data, isLoading, isError } = useCustom<AlertRule[]>({
    url: ALERT_RULES_PATH,
    method: "get",
    queryOptions: { staleTime: 5 * 60 * 1000 },
  });
  return { rules: data?.data ?? NO_RULES, isLoading, isError };
};
