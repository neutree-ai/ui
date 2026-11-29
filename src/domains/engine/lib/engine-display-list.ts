import {
  newestVersion,
  sortVersionsNewestFirst,
} from "@/foundation/role/version-order";
import { EMPTY_VALUE } from "@/foundation/type/EmptyValue";
import type { Engine, EngineVersion } from "../types";
import { isExceptionalEnginePhase } from "./engine-phase";

/** Non-steady phases first, so a broken engine is never buried in the grid. */
const PHASE_PRIORITY: Record<string, number> = {
  Failed: 0,
  Pending: 1,
  Deleted: 2,
  Created: 3,
};

/** An engine's place in the grid by phase; absent and unknown rank as Created. */
const phaseRank = (engine: Engine) =>
  PHASE_PRIORITY[engine.status?.phase ?? "Created"] ?? 3;

/**
 * The engines whose name contains the trimmed, case-insensitive `search`,
 * broken ones first, then by name.
 */
export function engineListOrder(engines: Engine[], search: string): Engine[] {
  const query = search.trim().toLowerCase();
  return engines
    .filter(
      (engine) => !query || engine.metadata.name.toLowerCase().includes(query),
    )
    .sort(
      (a, b) =>
        phaseRank(a) - phaseRank(b) ||
        a.metadata.name.localeCompare(b.metadata.name),
    );
}

/** The engine's detail page in `workspace`, by default its own. */
export const engineShowPath = (
  engine: Engine,
  workspace = engine.metadata.workspace ?? "",
) => `/${workspace}/engines/show/${engine.metadata.name}`;

/** An engine's versions newest first; the first one is the `latest`. */
export const engineVersionItems = (versions: EngineVersion[]) =>
  sortVersionsNewestFirst(versions).map((item, index) => ({
    version: item.version,
    latest: index === 0,
  }));

/**
 * What an engine card shows: its name and detail link, the newest version's
 * label (`-` when it has none), its tasks, and whether its phase is worth a
 * status badge.
 */
export function engineCardView(engine: Engine) {
  const versions = engine.spec.versions ?? [];
  return {
    name: engine.metadata.name,
    href: engineShowPath(engine),
    versions,
    newestLabel: newestVersion(versions)?.version ?? EMPTY_VALUE,
    tasks: engine.spec.supported_tasks ?? [],
    showsStatus: isExceptionalEnginePhase(engine.status?.phase),
  };
}
