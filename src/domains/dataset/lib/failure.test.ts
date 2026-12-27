import { describe, expect, it } from "vitest";
import { failureTextKey } from "./failure";

describe("failureTextKey", () => {
  it.each([
    ["ImageNotFound", "datasets.failure.imageNotFound"],
    ["SomethingNew", "datasets.failure.unknown"],
    [undefined, "datasets.failure.unknown"],
  ])("explains %s with %s", (reason, key) => {
    expect(failureTextKey(reason)).toBe(key);
  });
});
