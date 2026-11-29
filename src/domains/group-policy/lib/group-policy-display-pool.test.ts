import { describe, expect, it } from "vitest";
import type {
  GroupTokenPool,
  ScopeSubjectPolicy,
} from "@/domains/group-policy/types";
import {
  subjectQuotaView,
  tokenPoolRows,
  tokenPoolView,
} from "./group-policy-display-pool";

const usage = { used: 250_000, remaining: 1_250_000, resets_at: "2026-11-01" };

describe("tokenPoolView", () => {
  it("formats the limit, used and remaining tokens alike", () => {
    expect(
      tokenPoolView({ limit: 1_500_000, period: "monthly" }, usage),
    ).toEqual({
      limit: "1.5M",
      period: "monthly",
      usage: {
        used: "250K",
        remaining: "1.25M",
        resetsAt: "2026-11-01",
        exhausted: false,
      },
    });
  });

  it("clamps an overdrawn pool to zero and marks it exhausted", () => {
    const view = tokenPoolView(
      { limit: 1000, period: "daily" },
      { ...usage, remaining: -200 },
    );
    expect(view.usage).toMatchObject({ remaining: "0", exhausted: true });
  });

  it("has no usage when the pool was not read", () => {
    expect(tokenPoolView({ limit: 1000, period: "daily" }).usage).toBeNull();
  });
});

describe("tokenPoolRows", () => {
  const pool = (over: Partial<GroupTokenPool>) =>
    ({
      kind: "Team",
      name: "sre",
      token_limit: 1000,
      period: "daily",
      ...usage,
      ...over,
    }) as GroupTokenPool;

  it("names a pool by its scope and marks the subject's own one in that scope", () => {
    const rows = tokenPoolRows(
      [
        pool({}),
        pool({
          kind: "User",
          name: "u1",
          scope_kind: "Team",
          scope_name: "sre",
        }),
        pool({
          kind: "User",
          name: "u1",
          scope_kind: "Team",
          scope_name: "ops",
        }),
      ],
      { kind: "Team", name: "sre" },
    );
    expect(rows.map((row) => [row.testId, row.thisScope])).toEqual([
      ["Team-sre", false],
      ["User-sre", true],
      ["User-ops", false],
    ]);
    expect(rows[0].quota).toEqual({ limit: 1000, period: "daily" });
  });
});

describe("subjectQuotaView", () => {
  it.each([
    [undefined, null],
    [{ effective_remaining: null }, null],
    [{ effective_remaining: -5 }, { remaining: "0", exhausted: true }],
  ])("a row %j leaves %j in effect", (row, effective) => {
    expect(
      subjectQuotaView(row as ScopeSubjectPolicy | undefined).effective,
    ).toEqual(effective);
  });

  it("counts and names the allowed models", () => {
    const view = subjectQuotaView({
      id: 7,
      allowed_models: [{ model: "a" }, { model: "b", workspace: "ws" }],
    } as ScopeSubjectPolicy);
    expect(view).toMatchObject({
      id: 7,
      allowedCount: 2,
      allowedNames: "a, b",
    });
  });
});
