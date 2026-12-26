import { CircleCheck, CircleMinus, Clock3, HelpCircle } from "lucide-react";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import type { GpuSchedulingState } from "./device-resource-utils";

const statuses = {
  allowed: {
    icon: CircleCheck,
    label: "clusters.cordon.enabledStatus",
    color: "text-[var(--nt-text-colorful-positive)]",
  },
  blocked: {
    icon: CircleMinus,
    label: "clusters.cordon.disabledStatus",
    color: "text-[var(--nt-text-colorful-notice)]",
  },
  applying: {
    icon: Clock3,
    label: "clusters.cordon.applying",
    color: "text-muted-foreground",
  },
  unknown: {
    icon: HelpCircle,
    label: "clusters.cordon.unknown",
    color: "text-muted-foreground",
  },
};

export function GpuSchedulingStatus({ state }: { state?: GpuSchedulingState }) {
  const { t } = useTranslation();
  if (!state) return null;
  const { icon: Icon, label, color } = statuses[state];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium leading-4",
        color,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {t(label)}
    </span>
  );
}
