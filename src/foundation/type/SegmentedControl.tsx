import { Fragment, type ReactNode } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/foundation/lib/utils";

type SegmentedControlItem<TValue extends string> = {
  value: TValue;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
};

type SegmentedControlProps<TValue extends string> = {
  ariaLabel: string;
  value: TValue | null | undefined;
  items: SegmentedControlItem<TValue>[];
  onValueChange: (value: TValue) => void;
  className?: string;
  size?: "sm" | "md";
  /** `data-testid` of the group; each item gets `<testId>-option` and `data-value`. */
  testId?: string;
};

export function SegmentedControl<TValue extends string>({
  ariaLabel,
  value,
  items,
  onValueChange,
  className,
  size = "md",
  testId,
}: SegmentedControlProps<TValue>) {
  return (
    <TooltipProvider delayDuration={0}>
      <div
        aria-label={ariaLabel}
        className={cn(
          "inline-flex flex-wrap items-center rounded-[calc(var(--nt-radius-button)+2px)] bg-[var(--nt-fill-neutral-trans-3)] text-[var(--nt-text-neutral-secondary)]",
          size === "sm" ? "gap-0.5 p-0.5" : "gap-1 p-1",
          className,
        )}
        role="group"
        data-testid={testId}
      >
        {items.map((item) => {
          const selected = item.value === value;
          const button = (
            <button
              aria-label={
                typeof item.label === "string" &&
                typeof item.description === "string"
                  ? `${item.label}. ${item.description}`
                  : undefined
              }
              aria-pressed={selected}
              data-testid={testId && `${testId}-option`}
              data-value={testId && item.value}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--nt-radius-button)] font-medium [transition:background-color_var(--nt-motion-fast),color_var(--nt-motion-fast),box-shadow_var(--nt-motion-fast)] hover:bg-[var(--nt-fill-neutral-trans-3)] hover:text-[var(--nt-text-neutral-super)] focus-visible:[outline:2px_solid_var(--nt-stroke-outstanding-base)] focus-visible:[outline-offset:2px] disabled:pointer-events-none disabled:opacity-50",
                size === "sm" ? "h-6 px-2 text-xs" : "h-7 px-2.5 text-sm",
                selected &&
                  "bg-[var(--nt-fill-neutral-white)] font-semibold text-[var(--nt-text-colorful-outstanding)] shadow-[shadow:var(--nt-effect-button-shadow-push-button-ordinary)] ring-1 ring-[var(--nt-stroke-outstanding-light)] hover:bg-[var(--nt-fill-neutral-white)] hover:text-[var(--nt-text-colorful-outstanding)]",
              )}
              disabled={item.disabled}
              onClick={() => onValueChange(item.value)}
              type="button"
            >
              {typeof item.label === "string" ? (
                // A hidden bold copy holds the selected width, so choosing
                // an item does not move its neighbours.
                <span
                  className="inline-flex flex-col items-center after:invisible after:h-0 after:overflow-hidden after:font-semibold after:content-[attr(data-label)_/_'']"
                  data-label={item.label}
                >
                  {item.label}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  {item.label}
                </span>
              )}
            </button>
          );

          return (
            <Fragment key={item.value}>
              {item.description ? (
                <Tooltip>
                  <TooltipTrigger asChild>{button}</TooltipTrigger>
                  <TooltipContent
                    align="start"
                    className="max-w-xs leading-5"
                    side="bottom"
                  >
                    {item.description}
                  </TooltipContent>
                </Tooltip>
              ) : (
                button
              )}
            </Fragment>
          );
        })}
      </div>
    </TooltipProvider>
  );
}
