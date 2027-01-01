import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useTranslation } from "@/foundation/lib/i18n";
import { checkVRAM } from "@/foundation/recipe/vram";
import { formatMemoryBytes } from "@/foundation/role/unit";

type Props = {
  acceleratorProduct?: string | null;
  perGpuBytes?: number | null;
  gpuCount?: number | string | null;
  requiredBytes?: number | null;
};

// VRAMCheckBadge compares the VRAM one replica needs against the currently
// picked cluster accelerator × count. The accelerator model itself is never
// rendered — only the memory comparison matters here, and echoing a product
// name invites misreading recipe-declared reference hardware as the user's
// actual environment. Renders one of:
//   ✓ Sufficient VRAM: {total} available, {req} required
//   ⚠ Insufficient VRAM: {total} available, {req} required
//   ℹ Requires ≥ {req} VRAM   — no trustworthy accelerator data yet; show
//     the requirement alone rather than math derived from recipe defaults.
export const VRAMCheckBadge = ({
  acceleratorProduct,
  perGpuBytes,
  gpuCount,
  requiredBytes,
}: Props) => {
  const { t } = useTranslation();
  const result = checkVRAM({
    acceleratorProduct,
    perGpuBytes,
    gpuCount,
    requiredBytes,
  });

  if (result.kind === "unknown") {
    // Without a floor there is nothing meaningful to say at all.
    if (!requiredBytes || requiredBytes <= 0) return null;

    return (
      <div
        data-testid="vram-check-badge"
        data-state="required-only"
        className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t py-3"
      >
        <span className="text-sm text-muted-foreground">
          {t("endpoints.recipe.vramRequiredLabel", "Required VRAM")}
        </span>
        <span className="text-lg font-semibold tabular-nums text-foreground">
          {t("endpoints.recipe.vramRequiredMemory", "≥ {{memory}}", {
            memory: formatMemoryBytes(requiredBytes),
          })}
        </span>
      </div>
    );
  }

  const isOK = result.kind === "sufficient";
  const Icon = isOK ? CheckCircle2 : AlertTriangle;
  const cls = isOK
    ? "border-green-600/40 text-green-700 dark:text-green-400 bg-green-500/5"
    : "border-amber-600/50 text-amber-700 dark:text-amber-400 bg-amber-500/5";

  return (
    <div
      data-testid="vram-check-badge"
      data-state={result.kind}
      className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm ${cls}`}
    >
      <Icon className="size-4" />
      <span>
        {isOK
          ? t(
              "endpoints.recipe.vramCheckSufficient",
              "Sufficient VRAM: {{total}} available, {{required}} required",
              {
                total: formatMemoryBytes(result.totalBytes),
                required: formatMemoryBytes(result.requiredBytes),
              },
            )
          : t(
              "endpoints.recipe.vramCheckInsufficient",
              "Insufficient VRAM: {{total}} available, {{required}} required",
              {
                total: formatMemoryBytes(result.totalBytes),
                required: formatMemoryBytes(result.requiredBytes),
              },
            )}
      </span>
    </div>
  );
};
