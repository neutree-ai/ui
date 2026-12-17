import { describe, expect, it } from "vitest";
import { makeTarget, makeUpstream } from "../testing/fixtures";
import {
  incompatibleConfiguredParameters,
  parameterKeyError,
  parameterSchema,
  parameterSummary,
  parameterValueError,
  routeTargetProtocols,
} from "./model-defaults";

describe("model defaults", () => {
  it("suggests Chat keys only when every resolved target supports Chat", () => {
    const upstreams = [
      makeUpstream({ endpoint_ref: "local" }),
      makeUpstream({
        name: "b",
        upstream: { url: "", supported_protocols: ["openai.responses"] },
      }),
    ];
    const chat = makeTarget();
    const responses = makeTarget({ upstream: "b" });
    const selected = routeTargetProtocols([chat, responses], upstreams);
    expect(parameterSchema(undefined, [])).toHaveProperty("seed");
    expect(
      parameterSchema(undefined, routeTargetProtocols([chat], upstreams)),
    ).toHaveProperty("seed");
    expect(Object.keys(parameterSchema(undefined, selected)).sort()).toEqual([
      "max_tokens",
      "reasoning_effort",
      "temperature",
      "top_p",
    ]);
  });

  it("warns only for configured keys incompatible with a selected protocol", () => {
    const defaults = { seed: 0, stop: null, stop_sequences: ["end"], top_p: 1 };
    expect(
      incompatibleConfiguredParameters(defaults, [["anthropic.messages"]]),
    ).toEqual(["seed"]);
    expect(
      incompatibleConfiguredParameters(defaults, [
        ["openai.chat", "openai.responses"],
      ]),
    ).toEqual(["stop", "stop_sequences"]);
  });

  it("leaves hidden and nonstandard defaults intact as JSON", () => {
    const defaults = Object.freeze({ seed: 7, reasoning_effort: "custom" });
    const schema = parameterSchema(defaults, [["anthropic.messages"]]);
    expect(schema).not.toHaveProperty("seed");
    expect(schema).not.toHaveProperty("reasoning_effort");
    expect(parameterSchema(defaults, [])).toHaveProperty("seed");
  });

  it("rejects empty and reserved names regardless of case, but allows extensions", () => {
    expect(parameterKeyError("")).toBeDefined();
    expect(parameterKeyError("Stream_Options")).toBeDefined();
    expect(parameterKeyError("tools_enabled")).toBeUndefined();
  });

  it.each([NaN, Infinity, -Infinity, 2 ** 53, -(2 ** 53)])(
    "rejects nested unsafe number %s",
    (value) => {
      expect(parameterValueError({ options: [value] })).toBeDefined();
    },
  );

  it("allows finite fractions and both safe integer limits", () => {
    expect(
      parameterValueError([
        0.25,
        Number.MIN_SAFE_INTEGER,
        Number.MAX_SAFE_INTEGER,
      ]),
    ).toBeUndefined();
  });

  it("summarizes containers without expanding their contents", () => {
    expect(
      parameterSummary({ stop: ["end"], thinking: { budget: 6 }, seed: 1 }),
    ).toEqual({
      pills: ["stop: […]", "thinking: {…}"],
      remaining: 1,
    });
  });
});
