import { expect, it } from "vitest";
import { makeDataset } from "../testing/builders";
import { formatOffset, requestsUrl } from "./requests";

it.each([
  [null, null],
  [0, "00:00:00.000"],
  [3_723_045, "01:02:03.045"],
  [360_000_000, "100:00:00.000"],
])("formatOffset(%s) -> %s", (ms, expected) => {
  expect(formatOffset(ms)).toBe(expected);
});

it("escapes the workspace and the name in the preview route", () => {
  expect(
    requestsUrl(makeDataset({ metadata: { workspace: "a b", name: "x/y" } })),
  ).toBe("/datasets/a%20b/x%2Fy/requests");
});
