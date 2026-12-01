import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEOUT_MS,
  displayValueToMs,
  formatTimeout,
  getTimeoutError,
  msToDisplayValue,
} from "./convert-timeout";

describe("msToDisplayValue", () => {
  it("converts ms to seconds", () => {
    expect(msToDisplayValue(60000, "s")).toBe(60);
    expect(msToDisplayValue(1000, "s")).toBe(1);
    expect(msToDisplayValue(500, "s")).toBe(0.5);
  });

  it("converts ms to minutes", () => {
    expect(msToDisplayValue(60000, "min")).toBe(1);
    expect(msToDisplayValue(120000, "min")).toBe(2);
    expect(msToDisplayValue(30000, "min")).toBe(0.5);
  });
});

describe("displayValueToMs", () => {
  it("converts seconds to ms", () => {
    expect(displayValueToMs(60, "s")).toBe(60000);
    expect(displayValueToMs(1, "s")).toBe(1000);
    expect(displayValueToMs(0.5, "s")).toBe(500);
  });

  it("converts minutes to ms", () => {
    expect(displayValueToMs(1, "min")).toBe(60000);
    expect(displayValueToMs(2, "min")).toBe(120000);
    expect(displayValueToMs(0.5, "min")).toBe(30000);
  });

  it("avoids floating point drift", () => {
    expect(displayValueToMs(0.1, "s")).toBe(100);
    expect(displayValueToMs(1.1, "min")).toBe(66000);
  });
});

describe("formatTimeout", () => {
  it("formats exact minutes", () => {
    expect(formatTimeout(60000, "d")).toBe("1min");
    expect(formatTimeout(120000, "d")).toBe("2min");
  });

  it("formats seconds for non-exact minutes", () => {
    expect(formatTimeout(30000, "d")).toBe("30s");
    expect(formatTimeout(1000, "d")).toBe("1s");
    expect(formatTimeout(90000, "d")).toBe("90s");
  });

  it.each([null, undefined, 0, -1])("shows the default label for %s", (ms) => {
    expect(formatTimeout(ms, "default")).toBe("default");
  });
});

describe("getTimeoutError", () => {
  it.each([null, undefined, 1, DEFAULT_TIMEOUT_MS, 2147483646])(
    "accepts %s",
    (ms) => {
      expect(getTimeoutError(ms)).toBeNull();
    },
  );

  it.each([0, -1, 0.5, Number.NaN])("rejects %s as too small", (ms) => {
    expect(getTimeoutError(ms)).toEqual({
      key: "external_endpoints.validation.timeout_min",
    });
  });

  it("rejects values above the int32 limit", () => {
    expect(getTimeoutError(2147483647)).toEqual({
      key: "external_endpoints.validation.timeout_max",
      values: { value: "2147483" },
    });
  });
});
