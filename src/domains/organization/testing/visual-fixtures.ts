import { TEAM_KIND_LABEL } from "@/domains/organization/lib/team";
import type {
  MemberProfile,
  OrgUnit,
  OrgUnitMember,
  Team,
  TeamMember,
} from "@/domains/organization/types";
import {
  IDENTITY_SOURCE_LABEL,
  IDENTITY_SOURCE_NAME_LABEL,
} from "@/foundation/role/user-identity";
import { fixtureMetadata } from "@/foundation/testing/visual-fixtures";
import type { Metadata } from "@/foundation/types/basic-types";

const LDAP = "corp-ldap";
const SSO = "partner-sso";

const userId = (serial: number) =>
  `00000000-0000-4000-8000-000000000${String(serial).padStart(3, "0")}`;

/** User ids of the members below; `missing` has no readable profile. */
const USER_IDS = {
  avery: userId(101),
  blake: userId(102),
  casey: userId(103),
  devon: userId(104),
  missing: userId(105),
  emery: userId(106),
} as const;

const profile = (
  id: string,
  name: string,
  metadata: Partial<Metadata>,
  spec: MemberProfile["spec"],
): MemberProfile => ({ id, metadata: fixtureMetadata(name, metadata), spec });

/** A synced user with a display name and an email. */
export const averyProfile = profile(
  USER_IDS.avery,
  "avery",
  {
    display_name: "Avery Chen",
    labels: {
      [IDENTITY_SOURCE_LABEL]: "ldap",
      [IDENTITY_SOURCE_NAME_LABEL]: LDAP,
    },
  },
  { email: "avery@example.com" },
);

/** A local user without a display name. */
const blakeProfile = profile(
  USER_IDS.blake,
  "blake",
  {},
  { email: "blake@example.com" },
);

/** A user without an email. */
const caseyProfile = profile(
  USER_IDS.casey,
  "casey",
  { display_name: "Casey Diaz" },
  { email: null },
);

/** A user whose display name is blank and who has no spec at all. */
const devonProfile = profile(
  USER_IDS.devon,
  "devon",
  { display_name: "  " },
  null,
);

/** A user who is in no Team yet. */
const emeryProfile = profile(
  USER_IDS.emery,
  "emery",
  { display_name: "Emery Fox" },
  { email: "emery@example.com" },
);

/** The signed-in administrator of the mock backend, as user_profiles reads it. */
export const adminProfile = profile(
  "00000000-0000-4000-8000-000000000001",
  "admin",
  {},
  { email: "admin@example.com" },
);

export const memberProfiles: MemberProfile[] = [
  averyProfile,
  blakeProfile,
  caseyProfile,
  devonProfile,
  emeryProfile,
];

const unit = (
  id: number,
  name: string,
  path: string,
  {
    displayName = null,
    parent = null,
    source = LDAP,
    inactive = false,
  }: {
    displayName?: string | null;
    parent?: string | null;
    source?: string;
    inactive?: boolean;
  } = {},
): OrgUnit => ({
  id,
  api_version: "v1",
  kind: "OrgUnit",
  metadata: fixtureMetadata(name, { display_name: displayName }),
  spec: { identity_source: source, external_id: `ou=${name}`, parent },
  status: { phase: inactive ? "Inactive" : "Active" },
  path,
});

const engineeringUnit = unit(1, "engineering", "/1/", {
  displayName: "Engineering",
});
const platformUnit = unit(2, "eng-platform", "/1/2/", {
  displayName: "Platform",
  parent: "engineering",
});
const infraUnit = unit(3, "eng-platform-infra", "/1/2/3/", {
  displayName: "Infrastructure",
  parent: "eng-platform",
});
const researchUnit = unit(4, "eng-research", "/1/4/", {
  displayName: "Research",
  parent: "engineering",
});
const salesUnit = unit(5, "sales", "/5/", { displayName: "Sales" });
const legacySalesUnit = unit(6, "sales-legacy", "/5/6/", {
  displayName: "Legacy Sales",
  parent: "sales",
  inactive: true,
});
/** A department of a second source, without a display name. */
const partnerUnit = unit(7, "partner-ops", "/7/", { source: SSO });

/** Two sources, three levels deep, one inactive department. */
export const orgUnits: OrgUnit[] = [
  engineeringUnit,
  platformUnit,
  infraUnit,
  researchUnit,
  salesUnit,
  legacySalesUnit,
  partnerUnit,
];

const membership = (
  user: string,
  orgUnit: OrgUnit,
  identitySource: string | null,
  profileRow: MemberProfile | null,
): OrgUnitMember => ({
  user_id: user,
  org_unit_id: orgUnit.id,
  identity_source: identitySource,
  assigned_at: "2026-04-10T08:00:00Z",
  user_profiles: profileRow,
  org_units: orgUnit,
});

/** The direct members of Platform: synced, assigned by hand, and one without a profile. */
export const platformMembers: OrgUnitMember[] = [
  membership(USER_IDS.avery, platformUnit, LDAP, averyProfile),
  membership(USER_IDS.blake, platformUnit, null, blakeProfile),
  membership(USER_IDS.missing, platformUnit, LDAP, null),
];

/** Platform and its sub-departments. */
export const platformSubtreeMembers: OrgUnitMember[] = [
  ...platformMembers,
  membership(USER_IDS.casey, infraUnit, LDAP, caseyProfile),
];

/** Every membership, for the member picker's department paths. */
export const allOrgUnitMembers: OrgUnitMember[] = [
  ...platformSubtreeMembers,
  membership(USER_IDS.emery, researchUnit, null, emeryProfile),
];

/** Avery's primary department, as the user page reads it. */
export const averyMembership: OrgUnitMember = platformMembers[0];

const team = (
  id: number,
  name: string,
  {
    displayName = null,
    source = null,
    project = false,
    inactive = false,
  }: {
    displayName?: string | null;
    source?: string | null;
    project?: boolean;
    inactive?: boolean;
  } = {},
): Team => ({
  id,
  api_version: "v1",
  kind: "Team",
  metadata: fixtureMetadata(name, {
    display_name: displayName,
    labels: project ? { [TEAM_KIND_LABEL]: "project" } : {},
  }),
  spec: {
    identity_source: source,
    external_id: source ? `cn=${name}` : null,
  },
  status: { phase: inactive ? "Inactive" : "Active" },
});

/** A manual Team with members, a policy and role assignments. */
export const researchTeam = team(11, "research", {
  displayName: "Research Lab",
});
/** A manual Team marked as a project. */
export const pilotTeam = team(12, "chatbot-pilot", {
  displayName: "Chatbot Pilot",
  project: true,
});
/** A Team synced from LDAP. */
export const sreTeam = team(13, "corp-ldap-0a1b2c3d4e5f", {
  displayName: "SRE",
  source: LDAP,
});
const legacyTeam = team(14, "corp-ldap-112233445566", {
  displayName: "Legacy Ops",
  source: LDAP,
  inactive: true,
});
/** A manual Team without a display name. */
const designTeam = team(15, "design");

export const teams: Team[] = [
  researchTeam,
  pilotTeam,
  sreTeam,
  legacyTeam,
  designTeam,
];

const teamMember = (
  teamRow: Team,
  user: string,
  profileRow: MemberProfile | null,
): TeamMember => ({
  team_id: teamRow.id,
  user_id: user,
  created_at: "2026-04-20T10:00:00Z",
  user_profiles: profileRow,
  teams: teamRow,
});

/** Members of a Team: named, unnamed, without email or spec, and one without a profile. */
export const teamMembersOf = (teamRow: Team): TeamMember[] => [
  teamMember(teamRow, USER_IDS.avery, averyProfile),
  teamMember(teamRow, USER_IDS.blake, blakeProfile),
  teamMember(teamRow, USER_IDS.casey, caseyProfile),
  teamMember(teamRow, USER_IDS.devon, devonProfile),
  teamMember(teamRow, USER_IDS.missing, null),
];

/** Avery's Teams: manual, project, synced and inactive. */
export const averyTeams: TeamMember[] = [
  researchTeam,
  pilotTeam,
  sreTeam,
  legacyTeam,
].map((teamRow) => teamMember(teamRow, USER_IDS.avery, averyProfile));
