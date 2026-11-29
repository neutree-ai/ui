import { describe, expect, it } from "vitest";
import type { UserGroupPolicy } from "@/domains/group-policy/types";
import {
  entriesInWorkspace,
  mergedModelsView,
  modelAccessWorkspace,
  ownerPolicyApplies,
  userPolicyRows,
} from "./group-policy-display-user";

const entries = [{ model: "all" }, { model: "pinned", workspace: "ws2" }];

const own = {
  name: "own",
  subject_kind: "User",
  scope_kind: null,
  scope_name: null,
  scope_display_name: null,
  in_scope: false,
  allowed_models: entries,
  denied_models: null,
  token_quota: null,
} as const;

const policy: UserGroupPolicy = {
  allowed_models: null,
  denied_models: null,
  groups: [
    {
      kind: "OrgUnit",
      name: "rd",
      active: false,
      allowed_models: null,
      denied_models: entries,
    },
  ],
  subject_policies: [own],
};

it.each([
  ["ws2", ["ws1", "ws2"], false, "ws2"],
  ["", ["ws1", "ws2"], false, "ws1"],
  ["", [], true, ""],
  ["ws2", [], false, null],
])("picked %j of %j (loading %s) reads %j", (picked, names, loading, ws) => {
  expect(modelAccessWorkspace(picked, names, loading)).toBe(ws);
});

it.each([
  ["ws1", ["all"]],
  ["ws2", ["all", "pinned"]],
  [null, ["all", "pinned"]],
])("in workspace %j the entries %j apply", (workspace, models) => {
  expect(
    entriesInWorkspace(entries, workspace).map((entry) => entry.model),
  ).toEqual(models);
});

it("reads an unset merged deny list as empty and keeps no allow limit", () => {
  expect(mergedModelsView(policy)).toEqual({ allowed: null, denied: [] });
});

describe("userPolicyRows", () => {
  it("lists groups, then own policies, marking inactive and out-of-scope ones", () => {
    const rows = userPolicyRows(policy, "ws1");
    expect(
      rows.map((row) => [row.testId, row.inactiveHint, row.source.owner]),
    ).toEqual([
      ["group-OrgUnit-rd", "group_policies.effective.inactiveHint", "group"],
      ["own-own", "group_policies.subject.notInScope", "subject"],
    ]);
    expect(rows[0].denied).toEqual([{ model: "all" }]);
    expect(rows[1].allowed).toEqual([{ model: "all" }]);
  });
});

it.each([
  [undefined, false],
  [{ ...policy, groups: [] }, false],
  [policy, true],
  [
    { ...policy, groups: [], subject_policies: [{ ...own, in_scope: true }] },
    true,
  ],
])("an owner policy %# applies: %s", (owner, applies) => {
  expect(ownerPolicyApplies(owner)).toBe(applies);
});
