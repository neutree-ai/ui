import { describe, expect, it } from "vitest";
import { isModelCacheEditSupported } from "./model-cache-edit";

describe("isModelCacheEditSupported", () => {
  it.each([
    { version: undefined, supported: false },
    { version: "", supported: false },
    { version: "invalid", supported: false },
    { version: "v0.9.0", supported: false },
    { version: "v1.0.0", supported: false },
    { version: "v1.0.1", supported: true },
    { version: "v1.4.0-nightly-20261126", supported: true },
  ])("$version: $supported", ({ version, supported }) => {
    expect(isModelCacheEditSupported(version)).toBe(supported);
  });

  it.each([
    { observedVersion: "v1.0.0", supported: false },
    { observedVersion: "invalid", supported: false },
  ])(
    "observed $observedVersion overrides the newer spec",
    ({ observedVersion, supported }) => {
      expect(isModelCacheEditSupported("v1.4.0", observedVersion)).toBe(
        supported,
      );
    },
  );
});
