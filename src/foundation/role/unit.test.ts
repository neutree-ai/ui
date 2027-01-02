import { describe, expect, it } from "vitest";
import {
  decimalGbToBytes,
  formatBytes,
  formatMemoryBytes,
  formatMiBAsGiB,
  formatMiBAsGiBValue,
  formatRatio,
  formatToDecimal,
  formatTokens,
  mibToBytes,
} from "./unit";

describe("formatToDecimal", () => {
  it("formats a number", () => {
    expect(formatToDecimal(3.14)).toBe("3.1");
  });

  it("formats a numeric string", () => {
    expect(formatToDecimal("42")).toBe("42.0");
  });

  it("respects custom precision", () => {
    expect(formatToDecimal(1.23456, 3)).toBe("1.235");
  });

  it("returns null for null/undefined/empty", () => {
    expect(formatToDecimal(null)).toBeNull();
    expect(formatToDecimal(undefined)).toBeNull();
    expect(formatToDecimal("")).toBeNull();
  });

  it("returns null for non-numeric strings", () => {
    expect(formatToDecimal("abc")).toBeNull();
  });

  it("handles zero", () => {
    expect(formatToDecimal(0)).toBe("0.0");
    expect(formatToDecimal("0")).toBe("0.0");
  });
});

describe("formatTokens", () => {
  it("returns null for null/undefined", () => {
    expect(formatTokens(null)).toBeNull();
    expect(formatTokens(undefined)).toBeNull();
  });

  it("shows raw number below 1K", () => {
    expect(formatTokens(0)).toBe("0");
    expect(formatTokens(999)).toBe("999");
  });

  it("formats thousands with K suffix", () => {
    expect(formatTokens(1_000)).toBe("1K");
    expect(formatTokens(1_230)).toBe("1.23K");
    expect(formatTokens(45_600)).toBe("45.6K");
  });

  it("formats millions with M suffix", () => {
    expect(formatTokens(1_000_000)).toBe("1M");
    expect(formatTokens(1_234_567)).toBe("1.23M");
  });

  it("formats billions with B suffix", () => {
    expect(formatTokens(1_000_000_000)).toBe("1B");
    expect(formatTokens(2_500_000_000)).toBe("2.5B");
  });
});

describe("formatMiBAsGiB", () => {
  it("formats MiB values as GiB with one decimal by default", () => {
    expect(formatMiBAsGiB(8192)).toBe("8.0 GiB");
    expect(formatMiBAsGiBValue(15360)).toBe("15.0");
  });

  it("respects custom precision", () => {
    expect(formatMiBAsGiB(8192, 0)).toBe("8 GiB");
  });

  it("returns null for empty values", () => {
    expect(formatMiBAsGiB(null)).toBeNull();
    expect(formatMiBAsGiB(undefined)).toBeNull();
    expect(formatMiBAsGiB("")).toBeNull();
  });
});

describe("formatBytes", () => {
  it("scales into binary units", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1024)).toBe("1.0 KiB");
    expect(formatBytes(763366368)).toBe("728.0 MiB");
    expect(formatBytes(5 * 1024 ** 4)).toBe("5.0 TiB");
  });

  it("does not put a fraction on a raw byte count", () => {
    expect(formatBytes(3)).toBe("3 B");
  });

  it("keeps zero distinct from absent", () => {
    // A measured zero is a fact; a missing measurement is not, and the caller
    // decides how to word that.
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(null)).toBeNull();
    expect(formatBytes(undefined)).toBeNull();
  });
});

describe("formatRatio", () => {
  it.each([
    [0.2368, "23.7%"],
    [0, "0.0%"],
    [null, null],
    [Number.NaN, null],
  ])("%s -> %s", (ratio, expected) => {
    expect(formatRatio(ratio)).toBe(expected);
  });
});

describe("formatMemoryBytes", () => {
  it.each([
    { from: "48 GB", bytes: decimalGbToBytes(48), shown: "44.7 GiB" },
    { from: "80 GB", bytes: decimalGbToBytes(80), shown: "74.5 GiB" },
    { from: "140 GB", bytes: decimalGbToBytes(140), shown: "130.4 GiB" },
    { from: "2 TiB", bytes: mibToBytes(2 * 1024 ** 2), shown: "2048.0 GiB" },
    { from: "1024 MiB", bytes: mibToBytes(1024), shown: "1.0 GiB" },
    { from: "1023.96 MiB", bytes: mibToBytes(1023.96), shown: "1.0 GiB" },
    { from: "512 MiB", bytes: mibToBytes(512), shown: "512.0 MiB" },
  ])("shows $from as $shown", ({ bytes, shown }) => {
    expect(formatMemoryBytes(bytes)).toBe(shown);
  });
});
