import type { RecipeVariant } from "@/foundation/recipe/types";
import { decimalGbToBytes, formatMemoryBytes } from "@/foundation/role/unit";

// Per-GPU VRAM (decimal GB) for common accelerator products. Used to estimate
// total cluster VRAM against a variant's `vram_minimum_gb`. Numbers come from
// the upstream vLLM recipes `taxonomy.yaml` (gpu_count vs vram_gb).
//
// When a product isn't listed, the OOM-risk check returns "unknown" instead
// of false-positive warnings — we'd rather under-warn than scare on a missing
// entry.
const PER_GPU_VRAM_GB: Record<string, number> = {
  // NVIDIA Hopper
  H100: 80,
  H200: 141,
  // NVIDIA Blackwell
  B200: 180,
  B300: 268,
  GB200: 192,
  GB300: 288,
  // NVIDIA Ada / Ampere / Turing (legacy convenience)
  L40S: 48,
  L4: 24,
  A100: 80,
  A100_80GB: 80,
  A100_40GB: 40,
  A10G: 24,
  T4: 16,
  V100: 16,
  // AMD CDNA
  MI300X: 192,
  MI325X: 256,
  MI355X: 288,
};

// Accelerator product strings reported by a cluster are vendor-prefixed and
// decorated (e.g. "NVIDIA-H100-80GB-HBM3", "Tesla-V100-SXM2-16GB"), while
// recipe annotations and PER_GPU_VRAM_GB keys use bare model names ("H100",
// "V100"). matchesAcceleratorName lines the two schemes up by comparing the
// product's alphanumeric tokens against the bare names — so "H100" matches a
// product token of "H100" without an exact-string equality that never holds.
export function matchesAcceleratorName(
  product: string,
  names: Iterable<string>,
): boolean {
  const tokens = new Set(
    product
      .toUpperCase()
      .split(/[^A-Z0-9]+/)
      .filter(Boolean),
  );
  for (const name of names) {
    const n = name.trim().toUpperCase();
    if (n && tokens.has(n)) {
      return true;
    }
  }
  return false;
}

// resolvePerGpuBytes prefers the live per-GPU memory the cluster reports (passed
// in from accelerator_metadata) and only falls back to the static table when
// that is absent — and the fallback is token-matched so a vendor-prefixed
// product still resolves.
function resolvePerGpuBytes(
  livePerGpuBytes: number | null | undefined,
  product: string,
): number | undefined {
  if (livePerGpuBytes && livePerGpuBytes > 0) {
    return livePerGpuBytes;
  }
  if (PER_GPU_VRAM_GB[product]) {
    return decimalGbToBytes(PER_GPU_VRAM_GB[product]);
  }
  for (const [key, gb] of Object.entries(PER_GPU_VRAM_GB)) {
    if (matchesAcceleratorName(product, [key])) {
      return decimalGbToBytes(gb);
    }
  }
  return undefined;
}

type VRAMCheck =
  | { kind: "unknown"; reason: string }
  | {
      kind: "sufficient" | "insufficient";
      totalBytes: number;
      requiredBytes: number;
    };

/** Compares the VRAM of the chosen GPUs with the requirement, both in bytes:
 * the sources mix decimal GB and MiB, so their own figures do not compare. */
export function checkVRAM(opts: {
  acceleratorProduct?: string | null;
  // Live per-GPU memory from the selected cluster's accelerator metadata;
  // preferred over the static PER_GPU_VRAM_GB table when available.
  perGpuBytes?: number | null;
  gpuCount?: number | string | null;
  requiredBytes?: number | null;
}): VRAMCheck {
  if (!opts.requiredBytes || opts.requiredBytes <= 0) {
    return { kind: "unknown", reason: "no VRAM requirement" };
  }
  if (!opts.acceleratorProduct && !(opts.perGpuBytes && opts.perGpuBytes > 0)) {
    return { kind: "unknown", reason: "no accelerator selected yet" };
  }
  const perGpu = resolvePerGpuBytes(
    opts.perGpuBytes,
    opts.acceleratorProduct ?? "",
  );
  if (!perGpu) {
    return {
      kind: "unknown",
      reason: `unknown accelerator: ${opts.acceleratorProduct}`,
    };
  }
  const count = Number(opts.gpuCount ?? 0);
  if (!count || count <= 0) {
    return { kind: "unknown", reason: "no GPUs selected yet" };
  }
  const totalBytes = perGpu * count;
  return {
    kind: totalBytes >= opts.requiredBytes ? "sufficient" : "insufficient",
    totalBytes,
    requiredBytes: opts.requiredBytes,
  };
}

/** A variant's VRAM floor as shown, with the decimal GB figure its catalog
 * declares; null when it declares none. */
export function variantVramMinimum(variant: RecipeVariant) {
  const declaredGb = variant.vram_minimum_gb;
  if (declaredGb == null) return null;
  return {
    label: `≥${formatMemoryBytes(decimalGbToBytes(declaredGb))}`,
    declaredGb,
  };
}
