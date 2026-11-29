import { describe, expect, it } from "vitest";
import { acceptsNewKeys, disabledPatch } from "./account-state";

describe("acceptsNewKeys", () => {
  it("refuses new keys for a disabled application", () => {
    expect(acceptsNewKeys({ spec: { disabled: true } })).toBe(false);
    expect(acceptsNewKeys({ spec: { disabled: null } })).toBe(true);
    expect(acceptsNewKeys({ spec: null })).toBe(true);
  });
});

it("keeps the description beside the new disabled flag", () => {
  expect(
    disabledPatch({ spec: { description: "Calls models" } }, true),
  ).toEqual({ spec: { description: "Calls models", disabled: true } });
  expect(disabledPatch({ spec: null }, false)).toEqual({
    spec: { description: "", disabled: false },
  });
});
