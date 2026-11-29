import { describe, expect, it } from "vitest";
import { buildOrgTree, indexNodes } from "@/domains/organization/lib/org-tree";
import type {
  MemberProfile,
  OrgUnit,
  OrgUnitMember,
} from "@/domains/organization/types";
import {
  filterPickerUsers,
  memberEmail,
  memberNameCell,
  memberRowLabel,
  orgUnitMemberRows,
  pickerUserDetail,
  sortMemberRows,
  unitOfUserMap,
} from "./organization-display-members";

const profile = (
  id: string,
  displayName?: string,
  email?: string,
): MemberProfile => ({
  id,
  metadata: {
    name: id,
    display_name: displayName,
  } as MemberProfile["metadata"],
  spec: email ? { email } : null,
});

const unit = (id: number, path: string, displayName: string): OrgUnit =>
  ({
    id,
    kind: "OrgUnit",
    metadata: { name: `ou-${id}`, display_name: displayName },
    spec: { identity_source: "corp", external_id: `x${id}` },
    path,
  }) as OrgUnit;

const nodesById = indexNodes(
  buildOrgTree([
    unit(1, "/1/", "Corp"),
    unit(2, "/1/2/", "Eng"),
    unit(3, "/3/", "Other"),
  ]),
);

const membership = (
  user_id: string,
  org_unit_id: number,
  identity_source: string | null = null,
): OrgUnitMember => ({
  user_id,
  org_unit_id,
  identity_source,
  assigned_at: "2026-01-01T00:00:00Z",
});

describe("member table cells", () => {
  it("shows the technical name only below a human name", () => {
    expect(memberNameCell(profile("ann", "Ann"))).toEqual({
      name: "Ann",
      technicalName: "ann",
    });
    expect(memberNameCell(profile("bob", " "))).toEqual({
      name: "bob",
      technicalName: undefined,
    });
    expect(memberEmail(profile("ann", "Ann", "a@x.io"))).toBe("a@x.io");
    expect(memberEmail(null)).toBeUndefined();
  });

  it("sorts by display name and labels a row without profile by its UUID", () => {
    const rows = [
      { key: "u2", profile: profile("zed"), since: "" },
      { key: "u1", profile: profile("amy"), since: "" },
      { key: "u3", since: "" },
    ];
    expect(sortMemberRows(rows).map(memberRowLabel)).toEqual([
      "u3",
      "amy",
      "zed",
    ]);
  });
});

describe("orgUnitMemberRows", () => {
  it("names the readable path and a hand assignment's source", () => {
    const unreadable = {
      ...membership("u2", 9, "corp"),
      org_units: unit(9, "/9/", "Hidden"),
    };
    expect(
      orgUnitMemberRows(
        [membership("u1", 2), unreadable],
        nodesById,
        "Manual",
      ).map(({ department, source }) => ({ department, source })),
    ).toEqual([
      { department: "Corp / Eng", source: "Manual" },
      { department: "Hidden", source: "corp" },
    ]);
  });
});

describe("member picker", () => {
  const users = [
    profile("zoe", "Zoe", "zoe@x.io"),
    profile("adam", undefined, "boss@x.io"),
    profile("eve", "Eve"),
  ];
  const unitOfUser = unitOfUserMap(
    [membership("zoe", 2), membership("eve", 3), membership("adam", 99)],
    nodesById,
  );

  it("knows only readable departments", () => {
    expect([...unitOfUser.keys()]).toEqual(["zoe", "eve"]);
  });

  it.each([
    [{ query: "" }, ["adam", "eve", "zoe"]],
    [{ query: " BOSS " }, ["adam"]],
    [{ query: "zo" }, ["zoe"]],
    [{ query: "", unitId: 1 }, ["zoe"]],
    [{ query: "", unitId: 3 }, ["eve"]],
  ])("filters by %o", (filter, names) => {
    expect(
      filterPickerUsers(users, filter, unitOfUser).map((u) => u.id),
    ).toEqual(names);
  });

  it("details the technical name and email", () => {
    expect(pickerUserDetail(users[0])).toBe("zoe · zoe@x.io");
    expect(pickerUserDetail(users[2])).toBe("eve");
  });
});
