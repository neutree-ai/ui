import { describe, expect, it } from "vitest";
import { GLOBAL_WORKSPACE } from "@/foundation/hooks/use-workspace";
import { workspaceLabel } from "./workspace-label";

const t = (key: string) => key;

describe("workspaceLabel", () => {
  it.each([
    { workspace: "team-a", expected: "team-a" },
    { workspace: null, expected: "workspaces.options.global" },
    { workspace: GLOBAL_WORKSPACE, expected: "workspaces.options.global" },
  ])("$workspace reads as $expected", ({ workspace, expected }) => {
    expect(workspaceLabel(workspace, t)).toBe(expected);
  });
});
