import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "@/foundation/lib/i18n";
import {
  type DateRange,
  formatRangeLabel,
} from "@/foundation/role/DateRangePicker";

const RANGE_PRESETS = [7, 30, 90];

/**
 * Picking a day in a chart narrows the range itself to that day: there is no
 * second "focused day" state, so every panel follows the same scope and the
 * date control is both the state and the way back.
 */
export function useDayDrill({
  range,
  setRange,
  trailing,
  defaultDays,
}: {
  range: DateRange;
  setRange: (range: DateRange) => void;
  /** The window of the last `days` days, as the page counts today. */
  trailing: (days: number) => DateRange;
  /** The window the page opens on, and the way back when no other is known. */
  defaultDays: number;
}) {
  const { t, i18n } = useTranslation();
  // The range to come back to after drilling into a day, so the way back is
  // whatever the reader was looking at: a preset or their own custom window.
  const [lastRange, setLastRange] = useState<DateRange | null>(null);

  const changeRange = useCallback(
    (next: DateRange) => {
      setRange(next);
      // A single day picked in the calendar is itself a drill-down, so it is
      // not a place to come back to.
      if (next.start !== next.end) setLastRange(next);
    },
    [setRange],
  );

  const pickDay = useCallback(
    (day: string) => {
      setLastRange((previous) =>
        range.start === range.end ? previous : range,
      );
      setRange({ start: day, end: day });
    },
    [range, setRange],
  );

  const resetRange = useCallback(
    () => setRange(lastRange ?? trailing(defaultDays)),
    [lastRange, setRange, trailing, defaultDays],
  );

  // "Back to last 30 days" when the previous range was a preset, otherwise name
  // the window the reader picked themselves.
  const backLabel = useMemo(() => {
    const target = lastRange ?? trailing(defaultDays);
    const preset = RANGE_PRESETS.find((days) => {
      const candidate = trailing(days);
      return candidate.start === target.start && candidate.end === target.end;
    });
    return preset
      ? t("model_usage.daily.backToPreset", { days: preset })
      : t("model_usage.daily.backToRange", {
          range: formatRangeLabel(target, i18n?.language),
        });
  }, [lastRange, trailing, defaultDays, t, i18n?.language]);

  return {
    isSingleDay: range.start === range.end,
    changeRange,
    pickDay,
    resetRange,
    backLabel,
  };
}
