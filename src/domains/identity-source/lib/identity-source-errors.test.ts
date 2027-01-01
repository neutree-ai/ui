import { describe, expect, it } from "vitest";
import { identitySourceErrorMessage } from "./identity-source-errors";

const t = (key: string) => key;

describe("identitySourceErrorMessage", () => {
  it("translates a sync without a base DN", () => {
    expect(
      identitySourceErrorMessage(t, { code: "10369", message: "raw" }),
    ).toBe("identity_sources.errors.syncBaseDnRequired");
  });

  it("does not claim the query guard's 10330", () => {
    expect(
      identitySourceErrorMessage(t, { code: "10330", message: "raw" }),
    ).toBeUndefined();
  });
});
