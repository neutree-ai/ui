import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { formatModelInfoNumber, modelInfoView } from "./model-info-display";

describe("formatModelInfoNumber", () => {
  it.each([
    ["27781427952", "27.8B"],
    ["262144", "262K"],
    ["1000000", "1M"],
    ["999", "999"],
  ])("formats %s as %s", (value, expected) => {
    expect(formatModelInfoNumber(value)).toBe(expected);
  });

  it.each(["27B", "262k tokens", "unknown", ""])(
    "preserves registry-provided value %j",
    (value) => {
      expect(formatModelInfoNumber(value)).toBe(value);
    },
  );
});

describe("modelInfoView", () => {
  const t = ((_key: string, fallback: string) => fallback) as TFunction;

  it("labels the set values in order, abbreviating counts, and keeps architecture apart", () => {
    expect(
      modelInfoView(
        {
          context_length: "131072",
          quantization: "BF16",
          architecture: "Qwen3",
        },
        t,
      ),
    ).toEqual({
      items: [
        { label: "Quantization", value: "BF16" },
        { label: "Context", value: "131K" },
      ],
      architecture: "Qwen3",
    });
  });

  it.each([undefined, null, {}])("is null for %j", (info) => {
    expect(modelInfoView(info, t)).toBeNull();
  });
});
