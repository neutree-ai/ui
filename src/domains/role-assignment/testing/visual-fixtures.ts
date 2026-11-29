import type { RoleAssignment } from "@/domains/role-assignment/types";
import {
  fixtureMetadata,
  VISUAL_WORKSPACE,
} from "@/foundation/testing/visual-fixtures";

const teamAssignment = (
  id: number,
  name: string,
  team: string,
  deletionTimestamp: string | null = null,
): RoleAssignment => ({
  id,
  api_version: "v1",
  kind: "RoleAssignment",
  metadata: fixtureMetadata(name, {
    workspace: VISUAL_WORKSPACE,
    deletion_timestamp: deletionTimestamp,
  }),
  spec: {
    user_id: null,
    workspace: VISUAL_WORKSPACE,
    global: false,
    role: "workspace-user",
    subject_kind: "Team",
    subject_name: team,
  },
});

/** The research Team's assignments: one live, one being deleted. */
export const researchAssignments: RoleAssignment[] = [
  teamAssignment(21, "research-workspace-user", "research"),
  teamAssignment(22, "research-old-user", "research", "2026-05-31T12:00:00Z"),
];
