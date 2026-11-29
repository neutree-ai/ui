import { describe, expect, it } from "vitest";
import type { ModelCatalog } from "../types";
import { modelCatalogShowView } from "./model-catalog-display-show";

const catalog = (
  spec: Record<string, unknown>,
  annotations: Record<string, string> = {},
) =>
  ({
    metadata: { name: "qwen", workspace: "ws-a", annotations },
    spec,
  }) as unknown as ModelCatalog;

const recipe = catalog({
  model: { registry: "hf", name: "top" },
  resources: { cpu: 4 },
  base: { engine_args: { a: 1, b: 1 }, env: { X: "base" } },
  variants: {
    fp8: { model: { registry: "hf", name: "fp8" }, engine_args: { b: 2 } },
    default: { env: { X: "default" } },
  },
});

describe("modelCatalogShowView", () => {
  it.each([
    ["the selected variant", "fp8", "fp8"],
    ["the default without a selection", "", "default"],
    ["the default for an unknown selection", "gone", "default"],
  ])("reflects %s", (_case, selected, key) => {
    expect(modelCatalogShowView(recipe, selected).activeVariantKey).toBe(key);
  });

  it("falls back to the first variant without a default", () => {
    const view = modelCatalogShowView(
      catalog({ variants: { a: {}, b: {} } }),
      "",
    );
    expect(view.activeVariantKey).toBe("a");
  });

  it("merges the variant's arguments and env over base and falls back to the top-level model", () => {
    const fp8 = modelCatalogShowView(recipe, "fp8");
    expect(fp8).toMatchObject({
      model: { name: "fp8" },
      resources: { cpu: 4 },
      variables: { engine_args: { a: 1, b: 2 } },
      env: { X: "base" },
    });
    expect(modelCatalogShowView(recipe, "default")).toMatchObject({
      model: { name: "top" },
      env: { X: "default" },
    });
  });

  it("shows an ordinary catalog's own spec", () => {
    const view = modelCatalogShowView(
      catalog({ model: { registry: "hf", name: "m" }, variables: { k: 1 } }),
      "fp8",
    );
    expect(view).toMatchObject({
      isRecipe: false,
      variants: null,
      model: { name: "m" },
      variables: { k: 1 },
      env: null,
    });
  });

  it("lists the trimmed verified hardware", () => {
    const view = modelCatalogShowView(
      catalog({}, { "recipe.vllm.ai/hardware-verified": " H100, ,A100 " }),
      "",
    );
    expect(view.verifiedHardware).toEqual(["H100", "A100"]);
  });
});
