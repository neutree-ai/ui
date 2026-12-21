import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { benchmarkFormat } from "./format";

const t = ((key: string, values: Record<string, string>) =>
  `${key.split(".").pop()}:${Object.values(values).join(",")}`) as TFunction;
const format = benchmarkFormat(t, "en-US");

it.each([
  [8.44, "milliseconds:8.4"],
  [320.4, "milliseconds:320"],
  [999.4, "milliseconds:999"],
  [999.6, "seconds:1"],
  [2449, "seconds:2.4"],
])("duration %d -> %s", (ms, text) => {
  expect(format.duration(ms)).toBe(text);
});

it("keeps one unit on an axis", () => {
  expect(format.axisDuration(600, 2400)).toBe("seconds:0.6");
  expect(format.axisDuration(600, 900)).toBe("milliseconds:600");
});

it.each([
  [1, "100%"],
  [0.9998, "99.9%"],
  [0.876, "87.6%"],
  [0.0001, "0.1%"],
  [0, "0%"],
])("share %d -> %s", (ratio, text) => {
  expect(format.share(ratio)).toBe(text);
});

describe("a sentence", () => {
  it.each([
    [4138, "4,100"],
    [957, "960"],
    [84.4, "84"],
    [7.26, "7.3"],
  ])("says about %d as %s", (speed, text) => {
    expect(format.sentence({ key: "x", values: { speed } })).toBe(`x:${text}`);
  });
});
