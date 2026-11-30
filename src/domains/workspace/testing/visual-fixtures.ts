import type { Workspace } from "@/domains/workspace/types";
import {
  fixtureMetadata,
  VISUAL_WORKSPACE,
} from "@/foundation/testing/visual-fixtures";

const workspace = (
  id: number,
  name: string,
  deletionTimestamp: string | null = null,
): Workspace => ({
  id,
  api_version: "v1",
  kind: "Workspace",
  metadata: fixtureMetadata(name, { deletion_timestamp: deletionTimestamp }),
});

/** The workspace of every fixture, a second one, and one being deleted. */
export const workspaces: Workspace[] = [
  workspace(1, VISUAL_WORKSPACE),
  workspace(2, "staging"),
  workspace(3, "archive", "2026-05-31T12:00:00Z"),
];
