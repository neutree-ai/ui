import { describe, expect, it } from "vitest";
import { decimalGbToBytes, mibToBytes } from "@/foundation/role/unit";
import { checkVRAM, matchesAcceleratorName, variantVramMinimum } from "./vram";

describe("matchesAcceleratorName", () => {
  it("matches a bare name against a vendor-prefixed product string", () => {
    expect(matchesAcceleratorName("NVIDIA-H100-80GB-HBM3", ["H100"])).toBe(
      true,
    );
    expect(matchesAcceleratorName("Tesla-V100-SXM2-16GB", ["V100"])).toBe(true);
    expect(
      matchesAcceleratorName("NVIDIA-L40S", ["H200", "H100", "L40S"]),
    ).toBe(true);
  });

  it("is case-insensitive and trims names", () => {
    expect(matchesAcceleratorName("nvidia-h100-80gb", [" H100 "])).toBe(true);
  });

  it("does not match on partial tokens", () => {
    // "H100" must not match a product whose only similar token is "H1000".
    expect(matchesAcceleratorName("NVIDIA-H1000", ["H100"])).toBe(false);
    expect(matchesAcceleratorName("NVIDIA-A100-40GB", ["H100"])).toBe(false);
  });
});

describe("checkVRAM", () => {
  const GB48 = decimalGbToBytes(48);

  it("prefers live per-GPU memory over the static table", () => {
    // Product unknown to the table, but live memory is supplied.
    expect(
      checkVRAM({
        acceleratorProduct: "Brand-New-GPU-Z1",
        perGpuBytes: mibToBytes(98304),
        gpuCount: 2,
        requiredBytes: decimalGbToBytes(150),
      }),
    ).toMatchObject({ kind: "sufficient", totalBytes: mibToBytes(196608) });
  });

  it("resolves a vendor-prefixed product via the table when no live memory", () => {
    // "NVIDIA-H100-80GB" is not an exact table key but H100 is -> 80 GB/card.
    expect(
      checkVRAM({
        acceleratorProduct: "NVIDIA-H100-80GB",
        gpuCount: 1,
        requiredBytes: decimalGbToBytes(120),
      }),
    ).toMatchObject({ kind: "insufficient", totalBytes: 80e9 });
  });

  it.each([
    { name: "no live memory or table match", product: "Unknown-Card" },
    { name: "no accelerator", product: null },
    { name: "no requirement", product: "H100", required: null },
    { name: "no GPUs", product: "H100", count: 0 },
  ])(
    "returns unknown with $name",
    ({ product, required = GB48, count = 1 }) => {
      expect(
        checkVRAM({
          acceleratorProduct: product,
          gpuCount: count,
          requiredBytes: required,
        }).kind,
      ).toBe("unknown");
    },
  );

  it.each([
    { name: "two 24 GB cards", mib: 24564, count: 2, kind: "sufficient" },
    { name: "one 48 GB card", mib: 46068, count: 1, kind: "sufficient" },
    {
      name: "just below 48e9 bytes",
      mib: 45776,
      count: 1,
      kind: "insufficient",
    },
    { name: "just above 48e9 bytes", mib: 45777, count: 1, kind: "sufficient" },
  ])("$name against a 48 GB floor -> $kind", ({ mib, count, kind }) => {
    expect(
      checkVRAM({
        acceleratorProduct: "X",
        perGpuBytes: mibToBytes(mib),
        gpuCount: count,
        requiredBytes: GB48,
      }).kind,
    ).toBe(kind);
  });
});

describe("variantVramMinimum", () => {
  it("shows the decimal GB floor in GiB and keeps the declared figure", () => {
    expect(variantVramMinimum({ vram_minimum_gb: 48 })).toEqual({
      label: "≥44.7 GiB",
      declaredGb: 48,
    });
    expect(variantVramMinimum({})).toBeNull();
  });
});
