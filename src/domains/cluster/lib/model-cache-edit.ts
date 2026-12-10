import { compareVersions } from "compare-versions";

export function isModelCacheEditSupported(
  specVersion: string | null | undefined,
  observedVersion?: string | null,
): boolean {
  const version = observedVersion || specVersion;
  if (!version) return false;

  try {
    // Older clusters mount caches inside the Ray container instead of each engine.
    return compareVersions(version, "v1.0.0") > 0;
  } catch {
    return false;
  }
}
