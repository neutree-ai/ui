import { describe, expect, it } from "vitest";
import type { ModelSpec } from "@/foundation/types/serving-types";
import type { ModelCatalog } from "../types";
import {
  matchesCatalogSearch,
  modelCatalogCardView,
  representativeModel,
} from "./model-catalog-display-list";

const catalog = (spec: Partial<ModelCatalog["spec"]>) =>
  ({
    id: 7,
    metadata: { name: "qwen-recipe", workspace: "ws-a" },
    spec,
  }) as ModelCatalog;
const model = (name: string) => ({ registry: "hf", name }) as ModelSpec;

describe("representativeModel", () => {
  it.each([
    ["a named top-level model", { model: model("top") }, "top"],
    [
      "the default variant",
      {
        variants: {
          fp8: { model: model("fp8") },
          default: { model: model("def") },
        },
      },
      "def",
    ],
    [
      "the first variant with a model",
      { variants: { a: {}, b: { model: model("b") } } },
      "b",
    ],
  ])("prefers %s", (_case, spec, name) => {
    expect(representativeModel(catalog(spec).spec)?.name).toBe(name);
  });

  it("is null without any model", () => {
    expect(representativeModel(catalog({}).spec)).toBeNull();
  });
});

describe("modelCatalogCardView", () => {
  it("links by name and record workspace, deploys by id, and counts several variants", () => {
    const view = modelCatalogCardView(
      catalog({
        variants: {
          default: {
            model: { ...model("def"), task: "text-generation" } as ModelSpec,
          },
          fp8: { model: model("fp8") },
        },
      }),
    );
    expect(view).toMatchObject({
      id: "7",
      name: "qwen-recipe",
      workspace: "ws-a",
      modelName: "def",
      task: "text-generation",
      variantCount: 2,
    });
  });

  it("shows no variant count for a single variant", () => {
    const view = modelCatalogCardView(
      catalog({ variants: { default: { model: model("m") } } }),
    );
    expect(view.variantCount).toBeNull();
  });
});

describe("matchesCatalogSearch", () => {
  const recipe = catalog({
    variants: {
      fp8: { model: model("Qwen-FP8") },
      default: { model: model("Qwen-BF16") },
    },
  });

  it.each([
    ["", true],
    ["  RECIPE ", true],
    ["bf16", true],
    ["fp8", false],
  ])("query %j matches %s", (query, expected) => {
    expect(matchesCatalogSearch(recipe, query)).toBe(expected);
  });
});
