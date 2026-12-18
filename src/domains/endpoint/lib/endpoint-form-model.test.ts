// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { type FieldValues, useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";
import {
  alignTaskWithEngine,
  countModelChanges,
  engineAcceleratorCompatibilityUnknown,
  engineAcceleratorConflict,
  engineChoice,
  modelIdentity,
} from "./endpoint-form-model";

const versions = [{ version: "v0.8.0" }, { version: "v0.10.1" }];

const engineForm = (spec: Record<string, unknown>) =>
  renderHook(() => useForm<FieldValues>({ defaultValues: { spec } })).result
    .current;

describe("engineChoice", () => {
  it.each([
    [["embedding", "text-generation"], "text-generation"],
    [["embedding", "rerank"], "embedding"],
    [[], ""],
  ])("tasks %j -> %s", (tasks, task) => {
    expect(engineChoice("vllm", versions, tasks)).toEqual({
      engine: { engine: "vllm", version: "v0.10.1" },
      task,
    });
  });
});

describe("engineAcceleratorConflict", () => {
  const engine = { engine: "vllm", version: "v0.11.0" };
  const accelerator = { type: "ascend_npu", product: "Ascend-910B" };

  it("describes an explicit engine that does not serve the accelerator", () => {
    expect(
      engineAcceleratorConflict(engine, ["nvidia_gpu"], accelerator),
    ).toEqual({
      engine: "vllm",
      version: "v0.11.0",
      accelerator: "Ascend-910B",
    });
  });

  it.each([
    ["a supported accelerator", engine, ["ascend_npu"], accelerator, null],
    ["unknown engine images", engine, [], accelerator, null],
    ["no engine", undefined, ["nvidia_gpu"], accelerator, null],
    ["no accelerator", engine, ["nvidia_gpu"], null, null],
  ])("returns null for %s", (_name, selected, types, chosen, expected) => {
    expect(
      engineAcceleratorConflict(
        selected as typeof engine | undefined,
        types as string[],
        chosen as typeof accelerator | null,
      ),
    ).toEqual(expected);
  });
});

describe("engineAcceleratorCompatibilityUnknown", () => {
  it("reports an unknown image matrix for a selected accelerator", () => {
    expect(
      engineAcceleratorCompatibilityUnknown({ engine: "vllm" }, [], {
        type: "ascend_gpu",
        product: "Ascend-910B",
      }),
    ).toEqual({ accelerator: "Ascend-910B" });
  });

  it.each([
    ["known image types", ["nvidia_gpu"], null],
    ["no accelerator", [], null],
  ])("stays quiet for %s", (_name, types, expected) => {
    expect(
      engineAcceleratorCompatibilityUnknown(
        { engine: "vllm" },
        types,
        types.length === 0 ? { type: "" } : { type: "ascend_gpu" },
      ),
    ).toEqual(expected);
  });
});

describe("alignTaskWithEngine", () => {
  it.each([
    ["embedding", ["embedding"], "embedding"],
    ["rerank", ["embedding", "text-generation"], "text-generation"],
    ["rerank", [], "rerank"],
  ])("task %s with %j -> %s", (task, tasks, expected) => {
    const form = engineForm({ model: { task } });
    act(() => alignTaskWithEngine(form, tasks));
    expect(form.getValues("spec.model.task")).toBe(expected);
  });
});

describe("countModelChanges", () => {
  it("counts registry, name, version and file but not task", () => {
    const base = modelIdentity({ registry: "hf", name: "qwen", task: "a" });
    expect(
      countModelChanges(
        modelIdentity({ ...base, version: "v2", file: "x", task: "b" }),
        base,
      ),
    ).toBe(2);
  });
});
