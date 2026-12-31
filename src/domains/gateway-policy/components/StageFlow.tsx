import { ArrowDown } from "lucide-react";
import { type ReactNode, useId } from "react";
import type { Stage } from "@/domains/gateway-policy/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";

type Props = {
  selected: Stage;
  disabled?: boolean;
  onSelect?: (stage: Stage) => void;
};

export function StageFlow({ selected, onSelect, disabled }: Props) {
  const { t } = useTranslation();
  const group = useId();
  const node = (stage: Stage, step: string) => {
    const label = (
      <>
        <span aria-hidden="true">{step}</span>
        <span>{t(`gateway_policies.stages.${stage}`)}</span>
      </>
    );
    const base =
      "flex min-w-0 items-center gap-1 rounded-md border px-2 py-2 text-sm font-medium";
    const active = selected === stage;
    const color = active
      ? "border-primary bg-primary/10 text-primary"
      : "border-input bg-background";
    if (!onSelect)
      return (
        <div
          aria-current={active}
          className={cn(
            base,
            color,
            "justify-center",
            !active && "text-muted-foreground opacity-60",
          )}
        >
          {label}
        </div>
      );
    return (
      <label
        htmlFor={group + stage}
        className={cn(
          base,
          color,
          "focus-within:ring-2 focus-within:ring-ring",
          !disabled && "cursor-pointer hover:border-primary",
        )}
      >
        <input
          id={group + stage}
          type="radio"
          name={group}
          value={stage}
          checked={active}
          disabled={disabled}
          onChange={() => onSelect(stage)}
          className="mr-1 size-4 shrink-0 cursor-inherit accent-primary"
        />
        {label}
      </label>
    );
  };
  const arrow = <ArrowDown aria-hidden className="mx-auto size-4" />;
  return (
    <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
      <div className="grid grid-cols-1 gap-1">
        {node("ingress", "①")}
        {arrow}
        {node("request", "②")}
        {arrow}
        <InferenceFork>
          {node("response", "③")}
          {node("response_stream", "③")}
        </InferenceFork>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("gateway_policies.output")}
      </p>
      <p className="text-sm">{t(`gateway_policies.hints.${selected}`)}</p>
    </div>
  );
}

export function InferenceFork({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="min-w-0 space-y-1">
      <span className="block text-center text-xs font-medium text-muted-foreground">
        {t("gateway_policies.inference")}
      </span>
      <div className="relative grid grid-cols-2 gap-2 pt-4">
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-x-0 top-0 h-4 w-full text-muted-foreground"
        >
          <path
            d="M50 0V45H25V100 M50 45H75V100"
            stroke="currentColor"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {children}
      </div>
    </div>
  );
}
