import { describe, expect, it } from "vitest";
import type { ModelInfo } from "@/foundation/types/serving-types";
import {
  MOE_UNSET,
  modelEditInitialState,
  modelEditPatch,
  modelInfoPlaceholder,
} from "./model-registry-model-edit";

const info: ModelInfo = {
  architecture: "Llama",
  num_hidden_layers: 32,
  is_moe: false,
  field_sources: {
    architecture: "auto",
    num_hidden_layers: "manual",
    is_moe: "manual",
  },
};

it("loads only hand-filled values and the current alias", () => {
  const state = modelEditInitialState(info, "prod");
  expect(state.alias).toBe("prod");
  expect(state.fields).toMatchObject({
    architecture: "",
    num_hidden_layers: "32",
  });
  expect(state.isMoe).toBe("false");
  expect(modelEditInitialState(undefined, undefined).isMoe).toBe(MOE_UNSET);
});

it("shows any established value as a placeholder", () => {
  expect(modelInfoPlaceholder(info, "architecture")).toBe("Llama");
  expect(modelInfoPlaceholder(info, "head_dim")).toBe("");
});

describe("modelEditPatch", () => {
  const edit = (
    change: (s: ReturnType<typeof modelEditInitialState>) => void,
  ) => {
    const state = modelEditInitialState(info, "prod");
    change(state);
    return modelEditPatch(state, info, "prod");
  };

  it("is empty when nothing changed", () => {
    expect(edit(() => {})).toEqual({});
  });

  it("sends the trimmed alias when it changed", () => {
    expect(
      edit((s) => {
        s.alias = " next ";
      }),
    ).toEqual({ alias: "next" });
  });

  it("sends the whole hand-filled info, dropping blanks and non-numbers", () => {
    const body = edit((s) => {
      s.fields.architecture = " Qwen ";
      s.fields.head_dim = "abc";
      s.isMoe = MOE_UNSET;
    });
    expect(body).toEqual({
      info: { architecture: "Qwen", num_hidden_layers: 32 },
    });
  });
});
