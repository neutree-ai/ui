import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { alertStatePhases } from "@/domains/alert/lib/alert-display";
import type { AlertState } from "@/domains/alert/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { phaseTone } from "@/foundation/role/phases";

/** An alert's state as a toned chip, with what the state means on hover. */
export function AlertStateBadge({ state }: { state: AlertState }) {
  const { t } = useTranslation();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "cursor-help whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold",
            phaseTone(alertStatePhases, state),
          )}
        >
          {t(alertStatePhases.label(state))}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-[280px]">
        {t(`alerts.stateDescriptions.${state}`)}
      </TooltipContent>
    </Tooltip>
  );
}
