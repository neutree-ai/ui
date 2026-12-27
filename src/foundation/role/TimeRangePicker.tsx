import dayjs from "dayjs";
import { CalendarDays } from "lucide-react";
import {
  type ComponentPropsWithoutRef,
  type FormEvent,
  forwardRef,
  useId,
  useState,
} from "react";
import type { DateRange as RdpRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import {
  formatWindowLabel,
  minuteWindow,
  presetWindow,
  TIME_PRESETS,
  type TimePreset,
  type TimeWindow,
  windowDays,
  windowTimes,
} from "@/foundation/role/time-window";

type Translate = ReturnType<typeof useTranslation>["t"];

const presetLabel = (t: Translate, preset: TimePreset) => {
  if ("days" in preset) {
    return t("common.dateRange.lastDays", { days: preset.days });
  }
  return preset.minutes < 60
    ? t("common.timeRange.lastMinutes", { count: preset.minutes })
    : t("common.timeRange.lastHours", { count: preset.minutes / 60 });
};

type TimeRangePickerProps = {
  value: TimeWindow;
  onChange: (window: TimeWindow) => void;
} & Omit<ComponentPropsWithoutRef<typeof Button>, "value" | "onChange">;

// A time range: minute and day quick picks, a calendar for the days and two
// time inputs that narrow the picked days to the minute. Other props reach the
// trigger, so a form field can label it.
export const TimeRangePicker = forwardRef<
  HTMLButtonElement,
  TimeRangePickerProps
>(({ value, onChange, className, ...props }, ref) => {
  const { t, i18n } = useTranslation();
  // Bumped on every commit to remount the panel, so its draft restarts from
  // the committed window even when that window is unchanged.
  const [commits, setCommits] = useState(0);

  // A minute preset keeps its name; anything else names its dates and times.
  const label =
    value.preset && "minutes" in value.preset
      ? presetLabel(t, value.preset)
      : formatWindowLabel(value, i18n?.language);

  const commit = (next: TimeWindow) => {
    setCommits((n) => n + 1);
    onChange(next);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          ref={ref}
          type="button"
          variant="outline"
          {...props}
          className={cn("h-9 justify-start font-normal", className)}
        >
          <CalendarDays className="size-4" />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={8}
        className="max-h-[--radix-popover-content-available-height] w-auto overflow-y-auto p-0"
      >
        {/* Mounted only while open, so each visit starts from the committed window. */}
        <TimeRangePanel key={commits} value={value} onCommit={commit} />
      </PopoverContent>
    </Popover>
  );
});

function TimeRangePanel({
  value,
  onCommit,
}: {
  value: TimeWindow;
  onCommit: (window: TimeWindow) => void;
}) {
  const { t } = useTranslation();
  // As in the shared date-range picker, the first calendar click only anchors
  // a new start day and the second one commits the days.
  const [anchorDay, setAnchorDay] = useState<string | null>(null);
  const [times, setTimes] = useState(() => windowTimes(value));
  const timeId = useId();
  const timeLabels = {
    start: t("common.timeRange.startTime"),
    end: t("common.timeRange.endTime"),
  };

  const days = windowDays(value);
  const selected: RdpRange = anchorDay
    ? { from: dayjs(anchorDay).toDate(), to: undefined }
    : { from: dayjs(days.start).toDate(), to: dayjs(days.end).toDate() };

  // Picking days selects them whole; the time inputs then narrow them.
  const pickDay = (day: Date) => {
    const picked = dayjs(day).format("YYYY-MM-DD");
    if (!anchorDay) {
      setAnchorDay(picked);
      return;
    }
    onCommit(minuteWindow({ start: anchorDay, end: picked }));
  };

  const applyTimes = (event: FormEvent) => {
    event.preventDefault();
    // React bubbles this through the popover's portal to an enclosing form.
    event.stopPropagation();
    onCommit(minuteWindow(days, times.start, times.end));
  };

  return (
    // The quick picks sit beside the calendar, which keeps the panel low enough
    // to fit above or below its trigger in a short window.
    <div className="flex flex-col sm:flex-row">
      <div className="flex max-w-[280px] flex-wrap gap-1 border-b p-2 sm:flex-col sm:flex-nowrap sm:border-b-0 sm:border-r">
        {TIME_PRESETS.map((preset) => (
          <Button
            key={presetLabel(t, preset)}
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs sm:justify-start"
            onClick={() => onCommit(presetWindow(preset))}
          >
            {presetLabel(t, preset)}
          </Button>
        ))}
      </div>
      <div>
        <Calendar
          mode="range"
          defaultMonth={selected.from}
          selected={selected}
          onSelect={(_r: RdpRange | undefined, day: Date) => pickDay(day)}
        />
        <form
          className="flex items-end gap-2 border-t p-2"
          onSubmit={applyTimes}
        >
          {(["start", "end"] as const).map((edge) => (
            <div key={edge} className="grid gap-1">
              <Label
                htmlFor={`${timeId}-${edge}`}
                className="text-xs text-muted-foreground"
              >
                {timeLabels[edge]}
              </Label>
              <Input
                id={`${timeId}-${edge}`}
                type="time"
                step={60}
                required
                className="w-[104px]"
                value={times[edge]}
                onChange={(e) => setTimes({ ...times, [edge]: e.target.value })}
              />
            </div>
          ))}
          <Button
            type="submit"
            size="sm"
            className="h-8"
            disabled={!times.start || !times.end || anchorDay !== null}
          >
            {t("common.timeRange.apply")}
          </Button>
        </form>
      </div>
    </div>
  );
}
