import type { OrgTreeNode } from "@/domains/organization/lib/org-tree";
import { isInUnitSubtree } from "@/domains/organization/lib/org-tree";
import type {
  MemberProfile,
  OrgUnitMember,
  TeamMember,
} from "@/domains/organization/types";
import { displayName } from "@/foundation/role/display-name";
import { profileDisplayName } from "@/foundation/role/user-identity";

/** A row of `MemberTable`, keyed by user UUID. */
export type MemberRow = {
  key: string;
  profile?: MemberProfile | null;
  /** Shown only when the table has a department column. */
  department?: string;
  /** Shown only when the table has a source column. */
  source?: string;
  since: string;
};

/** Member rows in display-name order; rows without a profile come first. */
export const sortMemberRows = (rows: MemberRow[]) =>
  [...rows].sort((a, b) =>
    (a.profile ? displayName(a.profile.metadata) : "").localeCompare(
      b.profile ? displayName(b.profile.metadata) : "",
    ),
  );

/** A member's name: the user's display name, or the UUID without a profile. */
export const memberRowLabel = (row: MemberRow) =>
  row.profile ? displayName(row.profile.metadata) : row.key;

/** The user cell: the display name, with the technical name below a human one. */
export const memberNameCell = (profile: MemberProfile) => ({
  name: displayName(profile.metadata),
  technicalName: profile.metadata.display_name?.trim()
    ? profile.metadata.name
    : undefined,
});

export const memberEmail = (profile: MemberProfile | null | undefined) =>
  profile?.spec?.email || undefined;

/** Who wrote a department membership: its source, or `manualLabel` by hand. */
export const membershipSource = (
  membership: Pick<OrgUnitMember, "identity_source">,
  manualLabel: string,
) => membership.identity_source ?? manualLabel;

/** A department's member rows; the department is its readable path. */
export const orgUnitMemberRows = (
  members: OrgUnitMember[],
  nodesById: ReadonlyMap<number, OrgTreeNode>,
  manualLabel: string,
): MemberRow[] =>
  members.map((m) => ({
    key: m.user_id,
    profile: m.user_profiles,
    department:
      nodesById.get(m.org_unit_id)?.pathLabel ??
      m.org_units?.metadata.display_name ??
      undefined,
    source: membershipSource(m, manualLabel),
    since: m.assigned_at,
  }));

export const teamMemberRows = (members: TeamMember[]): MemberRow[] =>
  members.map((m) => ({
    key: m.user_id,
    profile: m.user_profiles,
    since: m.created_at,
  }));

export const memberUserIds = (members: { user_id: string }[]) =>
  new Set(members.map((m) => m.user_id));

type PickerUser = MemberProfile;

/** The readable department of each user, by user UUID. */
export function unitOfUserMap(
  memberships: OrgUnitMember[],
  unitsById: ReadonlyMap<number, OrgTreeNode>,
): Map<string, OrgTreeNode> {
  const map = new Map<string, OrgTreeNode>();
  for (const row of memberships) {
    const node = unitsById.get(row.org_unit_id);
    if (node) map.set(row.user_id, node);
  }
  return map;
}

/**
 * The member picker's users: name, display name or email contains the query
 * (case-insensitive), within the department subtree when one is given, in
 * display-name order.
 */
export function filterPickerUsers<U extends PickerUser>(
  users: U[],
  { query, unitId }: { query: string; unitId?: number },
  unitOfUser: ReadonlyMap<string, OrgTreeNode>,
): U[] {
  const needle = query.trim().toLowerCase();
  return users
    .filter(
      (user) =>
        !needle ||
        [user.metadata.name, user.metadata.display_name, user.spec?.email]
          .filter(Boolean)
          .some((text) => String(text).toLowerCase().includes(needle)),
    )
    .filter(
      (user) =>
        unitId === undefined ||
        isInUnitSubtree(unitOfUser.get(user.id)?.unit, unitId),
    )
    .sort((a, b) =>
      profileDisplayName(a.metadata).localeCompare(
        profileDisplayName(b.metadata),
      ),
    );
}

/** The picker's second line: technical name and email. */
export const pickerUserDetail = (user: PickerUser) =>
  [user.metadata.name, user.spec?.email].filter(Boolean).join(" · ");
