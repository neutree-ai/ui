import type { PropsWithChildren, ReactNode } from "react";
import { cn } from "@/foundation/lib/utils";
import { InfoHint } from "@/foundation/scene/InfoHint";

type FormCardGridProps = {
  title?: ReactNode;
  /** As `Section`'s: text, or an `InfoHint` with richer content. */
  hint?: ReactNode;
  testId?: string;
  className?: string;
  variant?: "card" | "section";
} & PropsWithChildren<unknown>;

export const FORM_GRID_GAP_CLASS = "gap-x-6 gap-y-4";

/** The four-column form grid, stacked to one column below `sm`. */
export const FORM_GRID_CLASS = `grid grid-cols-1 sm:grid-cols-4 ${FORM_GRID_GAP_CLASS}`;

export default function FormCardGrid({
  children,
  title,
  hint,
  testId,
  className,
  variant = "card",
}: FormCardGridProps) {
  const hintNode = typeof hint === "string" ? <InfoHint label={hint} /> : hint;
  if (variant === "section") {
    return (
      <section data-testid={testId} className={className}>
        {title && (
          <div className="px-6 pt-5">
            <div className="flex items-center gap-1">
              <h2 className="text-base font-semibold leading-6 text-[var(--nt-text-neutral-super)]">
                {title}
              </h2>
              {hintNode}
            </div>
          </div>
        )}
        <div className={cn(FORM_GRID_CLASS, "px-6 py-5")}>{children}</div>
      </section>
    );
  }

  return (
    <section
      data-testid={testId}
      className={cn(
        "rounded-[var(--nt-radius-card)] border border-[var(--nt-stroke-neutral-trans-2)] bg-[var(--nt-fill-neutral-white)] [box-shadow:var(--nt-effect-dashboard-card-shadow-normal)]",
        "first:mt-0",
        className,
      )}
    >
      {title && (
        <div className="border-b border-[var(--nt-stroke-neutral-trans-2)] px-5 py-3">
          <div className="flex items-center gap-1">
            <h2 className="text-base font-semibold leading-6 text-[var(--nt-text-neutral-super)]">
              {title}
            </h2>
            {hintNode}
          </div>
        </div>
      )}
      <div className={cn(FORM_GRID_CLASS, "px-5 py-4")}>{children}</div>
    </section>
  );
}
