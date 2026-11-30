import { newestVersion } from "@/foundation/role/version-order";
import type { Engine } from "../types";
import { engineShowPath, engineVersionItems } from "./engine-display-list";
import { isExceptionalEnginePhase } from "./engine-phase";

/**
 * What the detail page shows. The version `versionFromQuery` names exactly is
 * selected, else the newest (the API returns versions in creation order). The
 * version list, newest first with each entry linking to itself, appears only
 * with two or more versions.
 */
export function engineShowView(
  record: Engine,
  versionFromQuery: string | null,
) {
  const versions = record.spec.versions ?? [];
  const selected =
    versions.find((version) => version.version === versionFromQuery) ??
    newestVersion(versions);
  const items = engineVersionItems(versions);
  const path = engineShowPath(record);
  return {
    name: record.metadata.name,
    showsStatus: isExceptionalEnginePhase(record.status?.phase),
    tasks: record.spec.supported_tasks ?? [],
    selected: selected && {
      version: selected.version,
      valuesSchema: selected.values_schema,
    },
    versionList:
      items.length > 1
        ? items.map((item) => ({
            ...item,
            current: item.version === selected?.version,
            href: `${path}?version=${encodeURIComponent(item.version)}`,
          }))
        : [],
  };
}
