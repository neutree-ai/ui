// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { type FieldValues, useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";
import {
  alignedVgpuMemory,
  canonicalAcceleratorOption,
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

const H100 = { type: "nvidia_gpu", product: "H100" };
const H100_HBM3 = { type: "nvidia_gpu", product: "NVIDIA-H100-80GB-HBM3" };
const H100_NVL = { type: "nvidia_gpu", product: "NVIDIA-H100-NVL" };

describe("canonicalAcceleratorOption", () => {
  it.each([
    { name: "exact", current: T4, options: [T4, L4], expected: T4 },
    {
      name: "bare to full",
      current: H100,
      options: [H100_HBM3],
      expected: H100_HBM3,
    },
    {
      name: "full to bare",
      current: H100_HBM3,
      options: [H100],
      expected: H100,
    },
    {
      name: "exact over aliases",
      current: H100,
      options: [H100_HBM3, H100, H100_NVL],
      expected: H100,
    },
    {
      name: "ambiguous",
      current: H100,
      options: [H100_HBM3, H100_NVL],
      expected: null,
    },
    { name: "unoffered", current: L4, options: [T4], expected: null },
    {
      name: "no product, one of the type",
      current: { type: "nvidia_gpu" },
      options: [T4],
      expected: T4,
    },
    {
      name: "no product, several of the type",
      current: { type: "nvidia_gpu" },
      options: [T4, L4],
      expected: null,
    },
    {
      name: "other type",
      current: { type: "amd_gpu", product: "T4" },
      options: [T4],
      expected: null,
    },
  ])("$name", ({ current, options, expected }) => {
    expect(canonicalAcceleratorOption(current, options)).toEqual(expected);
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
    return form.getValues("spec.resources");
  };

  it("keeps an offered accelerator", () => {
    expect(reconciled(T4, [T4, L4])).toEqual({ accelerator: T4, gpu: "2" });
  });

  it("renames an alias to the cluster's product, keeping vGPU virtualization", () => {
    const virtualization = { memory_mib: 1024 };
    expect(
      reconciled({ ...H100, virtualization }, [H100_HBM3], [], true),
    ).toEqual({ accelerator: { ...H100_HBM3, virtualization }, gpu: "2" });
  });

  it.each([
    {
      name: "unoffered",
      current: { ...L4, virtualization: { memory_mib: 1024 } },
      engineTypes: [],
    },
    { name: "ambiguous", current: H100, engineTypes: [] },
    { name: "engine-incompatible", current: T4, engineTypes: ["amd_gpu"] },
    { name: "unset", current: null, engineTypes: [] },
  ])(
    "$name accelerator: none kept, GPU count zeroed",
    ({ current, engineTypes }) => {
      expect(
        reconciled(current, [T4, H100_HBM3, H100_NVL], engineTypes),
      ).toEqual({ accelerator: null, gpu: "0" });
    },
  );

  it("leaves null resources alone", () => {
    const form = renderHook(() =>
      useForm<FieldValues>({ defaultValues: { spec: { resources: null } } }),
    ).result.current;
    act(() => reconcileAccelerator(form, [T4], [], false));
    expect(form.getValues("spec.resources")).toBeNull();
  });
});

describe("catalogAcceleratorMismatch", () => {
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
