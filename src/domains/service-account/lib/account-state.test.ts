import { describe, expect, it } from "vitest";
import { acceptsNewKeys } from "./account-state";

describe("acceptsNewKeys", () => {
  it("refuses new keys for a disabled application", () => {
    expect(acceptsNewKeys({ spec: { disabled: true } })).toBe(false);
    expect(acceptsNewKeys({ spec: { disabled: null } })).toBe(true);
    expect(acceptsNewKeys({ spec: null })).toBe(true);
  });
});
