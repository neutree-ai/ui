import { describe, expect, it } from "vitest";
import {
  parameterKeyError,
  parameterSummary,
  parameterValueError,
} from "./model-defaults";

describe("model defaults", () => {
  it("rejects empty and reserved names regardless of case, but allows extensions", () => {
    expect(parameterKeyError("")).toBeDefined();
    expect(parameterKeyError("Stream_Options")).toBeDefined();
    expect(parameterKeyError("tools_enabled")).toBeUndefined();
  });

  it.each([NaN, Infinity, -Infinity, 2 ** 53, -(2 ** 53)])(
    "rejects nested unsafe number %s",
    (value) => {
      expect(parameterValueError({ options: [value] })).toBeDefined();
    },
  );

  it("allows finite fractions and both safe integer limits", () => {
    expect(
      parameterValueError([
        0.25,
        Number.MIN_SAFE_INTEGER,
        Number.MAX_SAFE_INTEGER,
      ]),
    ).toBeUndefined();
  });

  it("summarizes containers without expanding their contents", () => {
    expect(
      parameterSummary({ stop: ["end"], thinking: { budget: 6 }, seed: 1 }),
    ).toEqual({
      pills: ["stop: […]", "thinking: {…}"],
      remaining: 1,
    });
  });
});
