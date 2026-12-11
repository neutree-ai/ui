import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import {
  formatWindowLabel,
  minuteWindow,
  presetWindow,
  refreshedWindow,
  type TracePreset,
  windowDays,
  windowTimes,
} from "./time-window";

// Tests run with TZ=UTC, so local and UTC clock times coincide.
const now = dayjs("2026-12-11T10:31:20.500Z");

describe("presetWindow", () => {
  it.each<{ preset: TracePreset; start: string; end: string }>([
    {
      preset: { minutes: 15 },
      start: "2026-12-11T10:16:20.500Z",
      end: "2026-12-11T10:31:20.500Z",
    },
    {
      preset: { minutes: 1440 },
      start: "2026-12-10T10:31:20.500Z",
      end: "2026-12-11T10:31:20.500Z",
    },
    {
      preset: { days: 7 },
      start: "2026-12-05T00:00:00.000Z",
      end: "2026-12-11T23:59:59.999Z",
    },
  ])("$preset -> $start .. $end", ({ preset, start, end }) => {
    expect(presetWindow(preset, now)).toEqual({ start, end, preset });
  });
});

describe("minuteWindow", () => {
  it.each([
    {
      name: "whole days by default",
      args: [] as string[],
      window: ["2026-12-10T00:00:00.000Z", "2026-12-11T23:59:59.999Z"],
    },
    {
      name: "the start of the first minute through the end of the last",
      args: ["10:15", "10:30"],
      window: ["2026-12-10T10:15:00.000Z", "2026-12-11T10:30:59.999Z"],
    },
  ])("$name", ({ args, window: [start, end] }) => {
    const days = { start: "2026-12-10", end: "2026-12-11" };
    expect(minuteWindow(days, ...args)).toEqual({ start, end });
  });

  it("swaps a backwards pair of minutes", () => {
    const day = { start: "2026-12-11", end: "2026-12-11" };
    expect(minuteWindow(day, "10:30", "10:15")).toEqual({
      start: "2026-12-11T10:15:00.000Z",
      end: "2026-12-11T10:30:59.999Z",
    });
  });
});

it("reads the local days and clock times a window covers", () => {
  const window = {
    start: "2026-12-10T22:05:00.000Z",
    end: "2026-12-11T01:40:59.999Z",
  };
  expect(windowDays(window)).toEqual({
    start: "2026-12-10",
    end: "2026-12-11",
  });
  expect(windowTimes(window)).toEqual({ start: "22:05", end: "01:40" });
});

describe("refreshedWindow", () => {
  it("moves a preset window up to now", () => {
    const trailing = {
      start: "2026-12-11T09:26:20.500Z",
      end: "2026-12-11T10:26:20.500Z",
      preset: { minutes: 60 },
    } as const;
    expect(refreshedWindow(trailing, now)).toEqual({
      start: "2026-12-11T09:31:20.500Z",
      end: "2026-12-11T10:31:20.500Z",
      preset: { minutes: 60 },
    });
  });

  it.each([
    {
      name: "a picked window",
      window: {
        start: "2026-12-11T00:00:00.000Z",
        end: "2026-12-11T23:59:59.999Z",
      },
    },
    {
      name: "a day preset on the same day",
      window: {
        start: "2026-12-05T00:00:00.000Z",
        end: "2026-12-11T23:59:59.999Z",
        preset: { days: 7 },
      } as const,
    },
  ])("returns $name unchanged", ({ window }) => {
    expect(refreshedWindow(window, now)).toBe(window);
  });
});

describe("formatWindowLabel", () => {
  it.each([
    {
      start: "2026-12-05T00:00:00.000Z",
      end: "2026-12-11T23:59:59.999Z",
      label: "Dec 5 – Dec 11",
    },
    {
      start: "2026-12-11T10:15:00.000Z",
      end: "2026-12-11T10:30:59.999Z",
      label: "Dec 11, 10:15 – 10:30",
    },
    {
      start: "2026-12-10T22:00:00.000Z",
      end: "2026-12-11T02:00:59.999Z",
      label: "Dec 10, 22:00 – Dec 11, 02:00",
    },
  ])("$label", ({ start, end, label }) => {
    expect(formatWindowLabel({ start, end })).toBe(label);
  });
});
