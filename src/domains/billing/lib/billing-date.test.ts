import { expect, it } from "vitest";
import { addDays, isValidDate, localToday, resolveToday } from "./billing-date";

it.each([
  ["2026-11-30", true],
  ["2028-02-29", true],
  ["2026-02-29", false],
  ["2026-13-01", false],
  ["2026-1-01", false],
  ["", false],
])("isValidDate(%j) is %s", (value, valid) => {
  expect(isValidDate(value)).toBe(valid);
});

it("adds days across a month and a year end", () => {
  expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
});

it("today is the local day", () => {
  expect(localToday(new Date(2026, 10, 30, 23, 59))).toBe("2026-11-30");
});

it.each([
  ["2026-11-30", "2026-11-30"],
  [undefined, "2026-12-01"],
  [{}, "2026-12-01"],
  ["2026-11-31", "2026-12-01"],
])("resolveToday(%j) is %s with the browser on 2026-12-01", (server, today) => {
  expect(resolveToday(server, "2026-12-01")).toBe(today);
});
