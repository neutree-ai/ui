import { describe, expect, it } from "vitest";
import { isAlertReceiverEnabled } from "./alert-receiver";

describe("isAlertReceiverEnabled", () => {
  it.each([
    { spec: { enabled: undefined }, enabled: true },
    { spec: { enabled: true }, enabled: true },
    { spec: { enabled: false }, enabled: false },
    { spec: null, enabled: true },
  ])("$spec -> $enabled", ({ spec, enabled }) => {
    expect(
      isAlertReceiverEnabled(
        spec as Parameters<typeof isAlertReceiverEnabled>[0],
      ),
    ).toBe(enabled);
  });
});
