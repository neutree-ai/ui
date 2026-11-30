import { displayName } from "@/foundation/role/display-name";

/** The usage scope a Team opens: its technical name, labelled by display name. */
export function teamScope(team: {
  metadata: { name: string; display_name?: string | null };
}) {
  return {
    type: "team" as const,
    name: team.metadata.name,
    label: displayName(team.metadata),
  };
}
