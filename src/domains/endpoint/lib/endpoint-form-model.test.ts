// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { type FieldValues, useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";
import {
  alignTaskWithEngine,
  countModelChanges,
  engineAcceleratorNotice,
  engineChoice,
  engineSupportsAccelerator,
  engineSupportsNoClusterAccelerator,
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

describe("engineAcceleratorNotice", () => {
  const ascend = { type: "ascend_npu", product: "Ascend-910B" };

  it.each([
    {
      name: "images exclude the accelerator",
      engine: "vllm",
      types: ["nvidia_gpu"],
      accelerator: ascend,
      expected: { status: "incompatible", accelerator: "Ascend-910B" },
    },
    {
      name: "no image metadata",
      engine: "vllm",
      types: [],
      accelerator: ascend,
      expected: { status: "unknown", accelerator: "Ascend-910B" },
    },
    {
      name: "unnamed product shows the type",
      engine: "vllm",
      types: ["nvidia_gpu"],
      accelerator: { type: "ascend_npu" },
      expected: { status: "incompatible", accelerator: "ascend_npu" },
    },
    {
      name: "images include the accelerator",
      engine: "vllm",
      types: ["ascend_npu"],
      accelerator: ascend,
      expected: null,
    },
    {
      name: "legacy catalog vendor type",
      engine: "vllm",
      types: ["nvidia_gpu"],
      accelerator: { type: "nvidia", product: "L4" },
      expected: null,
    },
    {
      name: "no engine",
      engine: "",
      types: ["nvidia_gpu"],
      accelerator: ascend,
      expected: null,
    },
    {
      name: "no accelerator",
      engine: "vllm",
      types: ["nvidia_gpu"],
      accelerator: null,
      expected: null,
    },
  ])("$name", ({ engine, types, accelerator, expected }) => {
    expect(engineAcceleratorNotice(engine, types, accelerator)).toEqual(
      expected,
    );
  });
});

describe("engineSupportsAccelerator", () => {
  it.each([
    { types: ["nvidia_gpu"], type: "nvidia_gpu", expected: true },
    { types: ["nvidia_gpu"], type: "nvidia", expected: true },
    { types: ["nvidia_gpu"], type: "amd_gpu", expected: false },
    { types: [], type: "amd_gpu", expected: true },
  ])("$type with images $types -> $expected", ({ types, type, expected }) => {
    expect(engineSupportsAccelerator(types, type)).toBe(expected);
  });
});

describe("engineSupportsNoClusterAccelerator", () => {
  it.each([
    {
      engine: "vllm",
      types: ["nvidia_gpu"],
      cluster: ["amd_gpu"],
      expected: true,
    },
    {
      engine: "vllm",
      types: ["nvidia_gpu"],
      cluster: ["amd_gpu", "nvidia_gpu"],
      expected: false,
    },
    {
      engine: "vllm",
      types: ["nvidia_gpu"],
      cluster: ["nvidia"],
      expected: false,
    },
    { engine: "vllm", types: [], cluster: ["amd_gpu"], expected: false },
    { engine: "vllm", types: ["nvidia_gpu"], cluster: [], expected: false },
    {
      engine: "",
      types: ["nvidia_gpu"],
      cluster: ["amd_gpu"],
      expected: false,
    },
  ])(
    "engine '$engine', images $types, cluster $cluster -> $expected",
    ({ engine, types, cluster, expected }) => {
      expect(engineSupportsNoClusterAccelerator(engine, types, cluster)).toBe(
        expected,
      );
    },
  );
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
