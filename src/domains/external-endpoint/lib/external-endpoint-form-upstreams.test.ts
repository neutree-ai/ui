import { describe, expect, it } from "vitest";
import { makeUpstream } from "../testing/fixtures";
import {
  endpointRefChoices,
  endpointRefOptions,
  hasInvalidUpstreamNames,
  nameUnnamedUpstreams,
  newUpstreamName,
  quickUpstream,
} from "./external-endpoint-form-upstreams";

describe("quickUpstream", () => {
  const input = {
    url: "https://x",
    endpointRef: "ep",
    credential: "k",
    protocols: ["openai.responses" as const],
  };
  it.each([
    {
      type: "external" as const,
      shape: {
        upstream: {
          url: "https://x",
          supported_protocols: ["openai.responses"],
        },
        auth: { type: "bearer", credential: "k" },
      },
    },
    {
      type: "endpoint_ref" as const,
      shape: { upstream: null, auth: null, endpoint_ref: "ep" },
    },
  ])("builds an $type upstream", ({ type, shape }) => {
    expect(quickUpstream(type, input)).toEqual({
      model_mapping: {},
      models: null,
      ...shape,
    });
  });
});

describe("upstream names", () => {
  it("takes the first provider-N no stored or current name uses", () => {
    expect(
      newUpstreamName(["provider-1"], [makeUpstream({ name: "provider-2" })]),
    ).toBe("provider-3");
  });

  it.each([
    { names: ["a", "b"], invalid: false },
    { names: ["a", ""], invalid: true },
    { names: ["a", "a"], invalid: true },
  ])("$names invalid: $invalid", ({ names, invalid }) => {
    expect(hasInvalidUpstreamNames(names)).toBe(invalid);
  });

  it("names only rows with neither a stored nor a current name, keeping the others", () => {
    const upstreams = [
      makeUpstream({ name: "" }),
      makeUpstream({ name: "provider-1" }),
      makeUpstream({ name: "" }),
    ];
    const named = nameUnnamedUpstreams(upstreams, ["", "provider-1", "kept"]);
    expect(named.map((u) => u.name)).toEqual(["provider-2", "provider-1", ""]);
    expect(named[1]).toBe(upstreams[1]);
  });
});

describe("endpointRefOptions", () => {
  it("lists Running first and keeps a status only with a phase", () => {
    const options = endpointRefOptions([
      { metadata: { name: "pending" }, status: { phase: "Pending" } },
      { metadata: { name: "none" }, status: {} },
      { metadata: { name: "running" }, status: { phase: "Running" } },
    ]);
    expect(options.map((o) => [o.value, o.status?.phase])).toEqual([
      ["running", "Running"],
      ["pending", "Pending"],
      ["none", undefined],
    ]);
  });
});

describe("endpointRefChoices", () => {
  const options = endpointRefOptions([{ metadata: { name: "live" } }]);

  it("adds a stored ref missing from the list as a deleted option", () => {
    const choices = endpointRefChoices(options, "gone", true);
    expect(choices.deleted).toBe(true);
    expect(choices.options.at(-1)).toMatchObject({
      value: "gone",
      deleted: true,
    });
  });

  it.each([
    { case: "a listed ref", ref: "live", loaded: true },
    { case: "an empty ref", ref: "", loaded: true },
    { case: "a ref before the list loads", ref: "gone", loaded: false },
  ])("leaves $case alone", ({ ref, loaded }) => {
    expect(endpointRefChoices(options, ref, loaded)).toEqual({
      deleted: false,
      options,
    });
  });
});
