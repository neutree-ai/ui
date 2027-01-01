import { expect, it } from "vitest";
import type { RecipeVariant } from "@/foundation/recipe/types";
import { variantRows } from "./model-catalog-display-variants";

it("summarizes each variant, marking the default and leaving unset values null", () => {
  expect(
    variantRows({
      fast: {
        description: "Traffic",
        resources: { gpu: 1, cpu: 16, memory: 64, accelerator: null },
        vram_minimum_gb: 80,
      },
      default: { description: "", resources: { gpu: 2 } },
      bare: { resources: {} },
    } as unknown as Record<string, RecipeVariant>),
  ).toEqual([
    {
      key: "fast",
      isDefault: false,
      description: "Traffic",
      resources: "1 GPU · 16 CPU · 64 GiB",
      vramMinimum: { label: "≥74.5 GiB", declaredGb: 80 },
    },
    {
      key: "default",
      isDefault: true,
      description: null,
      resources: "2 GPU",
      vramMinimum: null,
    },
    {
      key: "bare",
      isDefault: false,
      description: null,
      resources: null,
      vramMinimum: null,
    },
  ]);
});
