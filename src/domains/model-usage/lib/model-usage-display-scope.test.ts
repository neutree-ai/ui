import { describe, expect, it } from "vitest";
import { teamScope } from "./model-usage-display-scope";

describe("teamScope", () => {
  it("opens the Team by technical name, labelled by display name or else name", () => {
    expect(
      teamScope({ metadata: { name: "team-a", display_name: "Team A" } }),
    ).toEqual({ type: "team", name: "team-a", label: "Team A" });
    expect(teamScope({ metadata: { name: "team-b" } }).label).toBe("team-b");
  });
});
