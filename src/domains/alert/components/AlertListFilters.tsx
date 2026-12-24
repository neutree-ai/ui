import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { useAlertListFilters } from "@/domains/alert/hooks/use-alert-list-filters";
import {
  STATE_FILTERS,
  type StateFilter,
} from "@/domains/alert/lib/alert-filters";
import { useTranslation } from "@/foundation/lib/i18n";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";

/** The state choice, and the endpoint the list is narrowed to (clearable). */
export function AlertListFilters({
  filters: { state, endpoint, setState, clearEndpoint },
}: {
  filters: ReturnType<typeof useAlertListFilters>;
}) {
  const { t } = useTranslation();
  return (
    <>
      <SegmentedControl<StateFilter>
        ariaLabel={t("alerts.fields.state")}
        testId="alert-state-filter"
        size="sm"
        value={state}
        items={STATE_FILTERS.map((value) => ({
          value,
          label: t(`alerts.filters.${value}`),
        }))}
        onValueChange={setState}
      />
      {endpoint && (
        <Button
          variant="outline"
          size="sm"
          className="h-8"
          onClick={clearEndpoint}
          aria-label={t("alerts.filters.clearEndpoint")}
        >
          {t("alerts.filters.endpoint", { endpoint })}
          <X className="h-3.5 w-3.5" />
        </Button>
      )}
    </>
  );
}
