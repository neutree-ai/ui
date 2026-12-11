import dayjs, { type Dayjs } from "dayjs";
import {
  type DateRange,
  formatRangeLabel,
} from "@/foundation/role/DateRangePicker";

// Quick picks of the access-log time range. Minute presets end at the moment
// they are picked; day presets cover whole local days up to the end of today.
// Traces are retained for at most 30 days, so no longer pick is offered.
export const TRACE_PRESETS = [
  { minutes: 15 },
  { minutes: 60 },
  { minutes: 360 },
  { minutes: 1440 },
  { days: 7 },
  { days: 30 },
] as const;

export type TracePreset = (typeof TRACE_PRESETS)[number];

// TraceWindow is the [start, end] instant pair the list, export and filter
// suggestions query with, as UTC ISO 8601 strings. `preset` records the quick
// pick it came from, so a refresh can move a trailing window up to now.
export type TraceWindow = { start: string; end: string; preset?: TracePreset };

export function presetWindow(preset: TracePreset, now = dayjs()): TraceWindow {
  if ("minutes" in preset) {
    return {
      start: now.subtract(preset.minutes, "minute").toISOString(),
      end: now.toISOString(),
      preset,
    };
  }
  return {
    start: now
      .subtract(preset.days - 1, "day")
      .startOf("day")
      .toISOString(),
    end: now.endOf("day").toISOString(),
    preset,
  };
}

// The window from the start of one local minute through the end of another, so
// 10:15–10:30 includes records stamped 10:30:59. With the default clock times
// it is the whole-day window the calendar has always produced. A backwards
// pair is swapped so the earlier minute always starts the window.
export function minuteWindow(
  days: DateRange,
  startTime = "00:00",
  endTime = "23:59",
): TraceWindow {
  const a = dayjs(`${days.start}T${startTime}`);
  const b = dayjs(`${days.end}T${endTime}`);
  const [first, last] = a.isAfter(b) ? [b, a] : [a, b];
  return {
    start: first.startOf("minute").toISOString(),
    end: last.endOf("minute").toISOString(),
  };
}

// The local days a window touches, for the calendar.
export const windowDays = (window: TraceWindow): DateRange => ({
  start: dayjs(window.start).format("YYYY-MM-DD"),
  end: dayjs(window.end).format("YYYY-MM-DD"),
});

// The local HH:mm a window starts and ends at, for the time inputs.
export const windowTimes = (window: TraceWindow) => ({
  start: dayjs(window.start).format("HH:mm"),
  end: dayjs(window.end).format("HH:mm"),
});

// What a refresh queries: a preset window moves up to now. The same object
// comes back when nothing moves (a picked window, or a day preset on the same
// day), so callers can tell a move by identity.
export function refreshedWindow(window: TraceWindow, now = dayjs()) {
  if (!window.preset) return window;
  const next = presetWindow(window.preset, now);
  return next.start === window.start && next.end === window.end ? window : next;
}

const isWholeDays = (start: Dayjs, end: Dayjs) =>
  start.isSame(start.startOf("day")) && end.isSame(end.endOf("day"));

// The control's label for a window that is not a minute preset. A window of
// whole days reads as the date-range label it always had; otherwise the local
// times are added, and an end on the same day shows its time only.
export function formatWindowLabel(
  window: TraceWindow,
  locale = "en-US",
): string {
  const start = dayjs(window.start);
  const end = dayjs(window.end);
  if (isWholeDays(start, end)) {
    return formatRangeLabel(windowDays(window), locale);
  }
  const clock = {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  } as const;
  const dated = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    ...clock,
  });
  const endFormat = start.isSame(end, "day")
    ? new Intl.DateTimeFormat(locale, clock)
    : dated;
  return `${dated.format(start.toDate())} – ${endFormat.format(end.toDate())}`;
}
