import { expect, it } from "vitest";
import {
  effectiveSourceOf,
  isProtectedAssignment,
  subjectOf,
} from "./role-assignment-display";

const spec = { user_id: null, role: "viewer", global: true, workspace: null };

it("names a User subject by user id and a group by its name", () => {
  expect(subjectOf({ ...spec, user_id: "u-1" })).toEqual({
    kind: "User",
    name: "u-1",
  });
  expect(
    subjectOf({ ...spec, subject_kind: "Team", subject_name: "sre" }),
  ).toEqual({ kind: "Team", name: "sre" });
  expect(subjectOf({ ...spec, subject_kind: "OrgUnit" })).toEqual({
    kind: "OrgUnit",
    name: "",
  });
});

it("reads an effective assignment's origin", () => {
  expect(
    effectiveSourceOf({
      id: 1,
      name: "own",
      spec,
      via_kind: "User",
      via_name: null,
    }),
  ).toEqual({ kind: "User", name: "" });
});

it("protects the seeded admin assignment only", () => {
  expect(
    isProtectedAssignment({
      metadata: { name: "admin-global-role-assignment" },
    }),
  ).toBe(true);
  expect(isProtectedAssignment({ metadata: { name: "admin-2" } })).toBe(false);
});
