import { describe, expect, it } from "vitest";
import { formatTick } from "./model-usage-display-date";

describe("formatTick", () => {
  it("formats a date as M/D and leaves other labels alone", () => {
    expect(formatTick("2026-09-07")).toBe("9/7");
    expect(formatTick("Other 7 (total)")).toBe("Other 7 (total)");
  });
});
