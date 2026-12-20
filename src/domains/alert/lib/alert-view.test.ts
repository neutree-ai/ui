import { describe, expect, it } from "vitest";
import { readAlertView, writeAlertView } from "./alert-view";

const params = (query: string) => new URLSearchParams(query);

describe("readAlertView", () => {
  it.each([
    { query: "", view: { state: "active" } },
    {
      query: "state=resolved&endpoint=chat&alert=42",
      view: { state: "resolved", endpoint: "chat", alert: 42 },
    },
    { query: "state=bogus&alert=4x", view: { state: "active" } },
  ])("?$query", ({ query, view }) => {
    expect(readAlertView(params(query))).toEqual({
      endpoint: undefined,
      alert: undefined,
      ...view,
    });
  });
});

describe("writeAlertView", () => {
  it("sets only the changed parts and keeps other parameters", () => {
    expect(
      writeAlertView(params("tab=x&state=stale"), { alert: 7 }).toString(),
    ).toBe("tab=x&state=stale&alert=7");
  });

  it("removes a cleared part and the default state", () => {
    expect(
      writeAlertView(params("state=stale&endpoint=chat&alert=7"), {
        state: "active",
        endpoint: undefined,
        alert: undefined,
      }).toString(),
    ).toBe("");
  });
});
