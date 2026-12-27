import { describe, expect, it } from "vitest";
import { failureTextKey } from "./failure";

describe("failureTextKey", () => {
  it.each([
    ["ImageNotFound", "benchmarks.failure.imageNotFound"],
    ["SomethingNew", "benchmarks.failure.unknown"],
    [undefined, "benchmarks.failure.unknown"],
  ])("explains %s with %s", (reason, key) => {
    expect(failureTextKey(reason)).toBe(key);
  });
});
