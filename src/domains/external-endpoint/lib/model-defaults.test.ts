import { describe, expect, it } from "vitest";
import { makeTarget } from "../testing/fixtures";
import type { UpstreamProtocol } from "../types";
import {
  incompatibleConfiguredParameters,
  parameterKeyError,
  parameterSchema,
  parameterSummary,
  parameterValueError,
  routeTargetProtocols,
} from "./model-defaults";

describe("model defaults", () => {
  const common = ["max_tokens", "reasoning_effort", "temperature", "top_p"];
  const chatOnly = [
    "frequency_penalty",
    "presence_penalty",
    "response_format",
    "seed",
  ];
  it.each([
    { targets: [], extra: chatOnly },
    { targets: [["openai.chat"]], extra: chatOnly },
    { targets: [["openai.responses"]], extra: ["reasoning", "text"] },
    {
      targets: [["anthropic.messages"]],
      extra: ["output_config", "thinking", "top_k"],
    },
    { targets: [["openai.chat"], ["openai.responses"]], extra: [] },
    {
      targets: [["openai.chat"], ["openai.chat", "openai.responses"]],
      extra: chatOnly,
    },
  ] as { targets: UpstreamProtocol[][]; extra: string[] }[])(
    "suggests for $targets the common parameters and $extra",
    ({ targets, extra }) => {
      expect(Object.keys(parameterSchema(undefined, targets)).sort()).toEqual(
        [...common, ...extra].sort(),
      );
    },
  );

  it("collects the protocols of the targets whose upstream is chosen", () => {
    const providers = [
      { value: "a", protocols: ["openai.responses" as const] },
      { value: "b", protocols: ["anthropic.messages" as const] },
    ];
    expect(
      routeTargetProtocols(providers, [
        makeTarget({ upstream: "b" }),
        makeTarget({ upstream: "" }),
      ]),
    ).toEqual([["anthropic.messages"]]);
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

  it("keeps matching object controls and leaves nonstandard defaults intact as JSON", () => {
    const defaults = Object.freeze({
      seed: 7,
      reasoning_effort: "custom",
      thinking: { type: "enabled", budget_tokens: 2048 },
      output_config: "custom",
    });
    const schema = parameterSchema(defaults, [["anthropic.messages"]]);
    expect(schema).not.toHaveProperty("seed");
    expect(schema).not.toHaveProperty("reasoning_effort");
    expect(schema).toHaveProperty("thinking.type", "object");
    expect(schema).not.toHaveProperty("output_config");
    expect(parameterSchema(defaults, [])).toHaveProperty("seed");
  });

  it.each([
    { key: "", error: "parameterNameRequired" },
    { key: "Stream_Options", error: "reservedParameter" },
    { key: "tools", error: "reservedParameter" },
  ])('rejects the name "$key": $error', ({ key, error }) => {
    expect(parameterKeyError(key)).toBe(
      `external_endpoints.validation.${error}`,
    );
  });

  it("allows a name that only starts like a reserved one", () => {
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
