// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { type FieldValues, useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";
import {
  alignedVgpuMemory,
  catalogAcceleratorMismatch,
  reconcileAccelerator,
  supportedVirtualization,
  virtualizationForCoreInput,
  virtualizationForMemoryInput,
} from "./endpoint-form-resources";

const T4 = { type: "nvidia_gpu", product: "Tesla-T4" };
const L4 = { type: "nvidia_gpu", product: "L4" };

const resourcesForm = (accelerator: unknown, gpu: unknown = "0") =>
  renderHook(() =>
    useForm<FieldValues>({
      defaultValues: { spec: { resources: { accelerator, gpu } } },
    }),
  ).result.current;

describe("supportedVirtualization", () => {
  const both = { memory_mib: 4096, core_percent: 25 };

  it.each([
    [{ core: true, memory: true }, both],
    [{ core: false, memory: true }, { memory_mib: 4096 }],
    [{ core: false, memory: false }, undefined],
  ])("supported %o -> %o", (supported, expected) => {
    expect(supportedVirtualization(both, supported)).toEqual(expected);
  });

  it("returns the same object when nothing is dropped", () => {
    expect(supportedVirtualization(both, { core: true, memory: true })).toBe(
      both,
    );
  });
});

describe("alignedVgpuMemory", () => {
  it("snaps the memory to a boundary the shown GiB rounds to", () => {
    expect(alignedVgpuMemory({ memory_mib: 1024 }, 15360, 1012)).toEqual({
      memory_mib: 1012,
    });
  });

  it("returns the same object when already aligned or unbounded", () => {
    const virtualization = { memory_mib: 4096 };
    expect(alignedVgpuMemory(virtualization, 15360, 8192)).toBe(virtualization);
    expect(alignedVgpuMemory(virtualization, 15360, null)).toBe(virtualization);
  });
});

describe("virtualizationForMemoryInput", () => {
  const current = { memory_mib: 2048, core_percent: 25 };

  it.each([
    ["4", { value: { core_percent: 25, memory_mib: 4096 } }],
    ["", { value: { core_percent: 25 } }],
    ["0", { value: { core_percent: 25 } }],
    ["abc", null],
  ])("%j -> %o", (raw, expected) => {
    expect(virtualizationForMemoryInput(raw, current, 15360, 15360)).toEqual(
      expected,
    );
  });
});

describe("virtualizationForCoreInput", () => {
  it.each([
    [
      "30",
      { memory_mib: 2048 },
      { value: { memory_mib: 2048, core_percent: 30 } },
    ],
    [
      "",
      { memory_mib: 2048, core_percent: 30 },
      { value: { memory_mib: 2048 } },
    ],
    ["0", { core_percent: 30 }, { value: undefined }],
    ["abc", { core_percent: 30 }, null],
  ])("%j on %o -> %o", (raw, current, expected) => {
    expect(virtualizationForCoreInput(raw, current)).toEqual(expected);
  });
});

describe("reconcileAccelerator", () => {
  const reconciled = (
    accelerator: unknown,
    options: (typeof T4)[],
    engineTypes: string[] = [],
    vgpuEnabled = false,
  ) => {
    const form = resourcesForm(accelerator, "2");
    act(() => reconcileAccelerator(form, options, engineTypes, vgpuEnabled));
    return {
      accelerator: form.getValues("spec.resources.accelerator"),
      gpu: form.getValues("spec.resources.gpu"),
    };
  };

  it("keeps an offered accelerator", () => {
    expect(reconciled(T4, [T4, L4])).toEqual({
      accelerator: T4,
      gpu: "2",
    });
  });

  it.each([
    {
      current: { type: "nvidia_gpu", product: "H100" },
      option: { type: "nvidia_gpu", product: "NVIDIA-H100-80GB-HBM3" },
    },
    {
      current: { type: "nvidia_gpu", product: "NVIDIA-H100-80GB-HBM3" },
      option: { type: "nvidia_gpu", product: "H100" },
    },
  ])(
    "canonicalizes $current.product to $option.product",
    ({ current, option }) => {
      expect(reconciled(current, [option])).toEqual({
        accelerator: option,
        gpu: "2",
      });
    },
  );

  it("keeps virtualization when canonicalizing a vGPU product alias", () => {
    expect(
      reconciled(
        {
          type: "nvidia_gpu",
          product: "H100",
          virtualization: { memory_mib: 1024 },
        },
        [{ type: "nvidia_gpu", product: "NVIDIA-H100-80GB-HBM3" }],
        [],
        true,
      ),
    ).toEqual({
      accelerator: {
        type: "nvidia_gpu",
        product: "NVIDIA-H100-80GB-HBM3",
        virtualization: { memory_mib: 1024 },
      },
      gpu: "2",
    });
  });

  it.each([
    { current: { ...L4, virtualization: { memory_mib: 1024 } }, options: [T4] },
    { current: { type: "amd_gpu", product: "MI300" }, options: [T4, L4] },
    { current: null, options: [T4] },
    { current: null, options: [T4, L4] },
  ])(
    "leaves $current.product unset among $options.length offered option(s)",
    ({ current, options }) => {
      expect(reconciled(current, options)).toEqual({
        accelerator: null,
        gpu: "0",
      });
    },
  );

  it("drops an accelerator the engine ships no image for", () => {
    expect(reconciled(T4, [T4], ["amd_gpu"])).toEqual({
      accelerator: null,
      gpu: "0",
    });
  });
});

describe("catalogAcceleratorMismatch", () => {
  const H100 = { type: "nvidia_gpu", product: "H100" };

  it.each([
    [null, H100, false],
    [T4, null, false],
    [T4, { type: "nvidia_gpu", product: "T4" }, false],
    [T4, H100, true],
    [T4, { type: "amd_gpu", product: "Tesla-T4" }, true],
  ])(
    "selected %o against catalog %o -> %s",
    (selected, reference, expected) => {
      expect(catalogAcceleratorMismatch(selected, reference)).toBe(expected);
    },
  );
});
