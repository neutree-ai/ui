import { subjectKindOf } from "@/domains/role-assignment/lib/subject";
import type {
  EffectiveRoleAssignment,
  RoleAssignmentSpec,
  RoleAssignmentSubjectKind,
} from "@/domains/role-assignment/types";

/** A subject by kind: a user id for User, a group's metadata.name otherwise. */
type SubjectRef = { kind: RoleAssignmentSubjectKind; name: string };

/** The subject an assignment names; "" when the identity is unset. */
export const subjectOf = (spec: RoleAssignmentSpec): SubjectRef => {
  const kind = subjectKindOf(spec);
  return {
    kind,
    name: (kind === "User" ? spec.user_id : spec.subject_name) ?? "",
  };
};

/** Where an effective assignment comes from: the user's own, or a group. */
export const effectiveSourceOf = (
  row: EffectiveRoleAssignment,
): SubjectRef => ({
  kind: row.via_kind,
  name: row.via_name ?? "",
});

const ADMIN_GLOBAL_ASSIGNMENT = "admin-global-role-assignment";

/** The seeded admin assignment, which the server refuses to update or delete. */
export const isProtectedAssignment = (assignment: {
  metadata: { name: string };
}) => assignment.metadata.name === ADMIN_GLOBAL_ASSIGNMENT;
