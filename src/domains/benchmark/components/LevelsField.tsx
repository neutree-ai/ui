import { Plus, X } from "lucide-react";
import { forwardRef } from "react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/foundation/lib/i18n";
import { NumberInput } from "@/foundation/type/NumberInput";
import { useBenchmarkFormat } from "../hooks/use-benchmark-format";
import {
  canAddLevel,
  type LevelInput,
  requestsOf,
  totalRequests,
  withNextLevel,
} from "../lib/benchmark-form";
import { LIMITS } from "../lib/thresholds";

type LevelsProps = {
  value?: LevelInput[];
  onChange?: (levels: LevelInput[]) => void;
};

const changed = (
  levels: LevelInput[],
  index: number,
  change: Partial<LevelInput>,
) =>
  levels.map((level, at) => (at === index ? { ...level, ...change } : level));

/** The concurrencies to measure, and how many requests that sends. */
export const ConcurrencyInputs = forwardRef<HTMLFieldSetElement, LevelsProps>(
  ({ value: levels = [], onChange }, ref) => {
    const { t } = useTranslation();
    const { number } = useBenchmarkFormat();

    return (
      <fieldset
        ref={ref}
        tabIndex={-1}
        aria-label={t("benchmarks.fields.concurrency")}
        className="outline-none"
      >
        <div className="flex flex-wrap items-center gap-2">
          {levels.map((level, index) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: a level has no identity but its place
              key={index}
              className="flex items-center"
            >
              <NumberInput
                min={1}
                max={LIMITS.concurrency}
                step={1}
                value={level.concurrency}
                onValueChange={(concurrency) =>
                  onChange?.(changed(levels, index, { concurrency }))
                }
                aria-label={t("benchmarks.form.concurrencyOf", {
                  number: index + 1,
                })}
                className="w-20"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground"
                disabled={levels.length === 1}
                aria-label={t("benchmarks.form.removeLevel", {
                  value: level.concurrency,
                })}
                onClick={() =>
                  onChange?.(levels.filter((_, at) => at !== index))
                }
              >
                <X className="size-4" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canAddLevel(levels)}
            onClick={() => onChange?.(withNextLevel(levels))}
          >
            <Plus className="mr-1 size-4" />
            {t("benchmarks.form.addLevel")}
          </Button>
        </div>
        <p className="mt-3 text-sm leading-6">
          {t("benchmarks.form.total", {
            value: number(totalRequests(levels)),
          })}
        </p>
      </fieldset>
    );
  },
);
ConcurrencyInputs.displayName = "ConcurrencyInputs";

/** The number of requests of each level; clearing one restores the default. */
export function RequestInputs({ value: levels = [], onChange }: LevelsProps) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {levels.map((level, index) => {
        const label = t("benchmarks.values.concurrency", {
          value: level.concurrency,
        });
        return (
          // biome-ignore lint/a11y/noLabelWithoutControl: NumberInput renders the input
          <label
            // biome-ignore lint/suspicious/noArrayIndexKey: a level has no identity but its place
            key={index}
            className="space-y-1 text-xs text-muted-foreground"
          >
            <span>{label}</span>
            <NumberInput
              min={1}
              max={LIMITS.requests}
              step={1}
              value={requestsOf(level)}
              onValueChange={(requests) =>
                onChange?.(changed(levels, index, { requests }))
              }
              onInvalidBlur={() =>
                onChange?.(changed(levels, index, { requests: null }))
              }
            />
          </label>
        );
      })}
    </div>
  );
}
