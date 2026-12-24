import { describe, expect, it } from "vitest";
import { makeAlert } from "@/domains/alert/testing/builders";
import { fieldKeys, fieldValue } from "@/foundation/testing/detail-fields";
import { alertDetailFields } from "./detail-fields";

const keys = (alert = makeAlert()) => fieldKeys(alertDetailFields(alert));

describe("alertDetailFields", () => {
  it.each([
    { state: "firing", times: ["staleAfter"] },
    { state: "stale", times: ["staleAt"] },
    { state: "resolved", times: ["endsAt", "resolvedAt"] },
  ] as const)("shows the times of a $state alert", ({ state, times }) => {
    const stateTimes = ["staleAfter", "staleAt", "endsAt", "resolvedAt"];

    expect(
      keys(makeAlert({ state })).filter((key) =>
        stateTimes.includes(key ?? ""),
      ),
    ).toEqual(times);
  });

  it("links the sender only when the alert has a generator URL", () => {
    expect(keys()).not.toContain("generatorUrl");
    expect(keys(makeAlert({ generator_url: "http://core/x" }))).toContain(
      "generatorUrl",
    );
  });

  it("reads a global alert's workspace as global", () => {
    const alert = makeAlert({ workspace: null });

    expect(fieldValue(alertDetailFields(alert), "workspace", alert)).toBe(
      "alerts.values.global",
    );
  });
});
