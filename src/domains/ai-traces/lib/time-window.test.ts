import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import {
  formatWindowLabel,
  minuteWindow,
  presetWindow,
  refreshedWindow,
  windowDays,
  windowTimes,
} from "./time-window";

// Tests run with TZ=UTC, so local and UTC clock times coincide.
const now = dayjs("2026-12-11T10:31:20.500Z");

describe("presetWindow", () => {
  it.each([
    { preset: { minutes: 15 as const }, start: "2026-12-11T10:16:20.500Z" },
    { preset: { minutes: 1440 as const }, start: "2026-12-10T10:31:20.500Z" },
  ])("ends a $preset.minutes minute window now", ({ preset, start }) => {
    expect(presetWindow(preset, now)).toEqual({
      start,
      end: "2026-12-11T10:31:20.500Z",
      preset,
    });
  });

  it("covers whole days through the end of today for a day preset", () => {
    expect(presetWindow({ days: 7 }, now)).toEqual({
      start: "2026-12-05T00:00:00.000Z",
      end: "2026-12-11T23:59:59.999Z",
      preset: { days: 7 },
    });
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

it("reads back the days and clock times a window covers", () => {
  const window = minuteWindow(
    { start: "2026-12-10", end: "2026-12-11" },
    "22:05",
    "01:40",
  );
  expect(windowDays(window)).toEqual({
    start: "2026-12-10",
    end: "2026-12-11",
  });
  expect(windowTimes(window)).toEqual({ start: "22:05", end: "01:40" });
});

it("moves only a preset window up to now on refresh", () => {
  const picked = minuteWindow({ start: "2026-12-11", end: "2026-12-11" });
  expect(refreshedWindow(picked, now)).toBe(picked);

  const trailing = presetWindow({ minutes: 60 }, now.subtract(5, "minute"));
  expect(refreshedWindow(trailing, now)).toEqual(
    presetWindow({ minutes: 60 }, now),
  );
});

describe("formatWindowLabel", () => {
  it.each([
    {
      times: [] as string[],
      days: ["2026-12-05", "2026-12-11"],
      label: "Dec 5 – Dec 11",
    },
    {
      times: ["10:15", "10:30"],
      days: ["2026-12-11", "2026-12-11"],
      label: "Dec 11, 10:15 – 10:30",
    },
    {
      times: ["22:00", "02:00"],
      days: ["2026-12-10", "2026-12-11"],
      label: "Dec 10, 22:00 – Dec 11, 02:00",
    },
  ])("$label", ({ times, days: [start, end], label }) => {
    expect(formatWindowLabel(minuteWindow({ start, end }, ...times))).toBe(
      label,
    );
  });
});
