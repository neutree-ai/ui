import { describe, expect, it } from "vitest";
import {
  getUpstreamProtocolSelection,
  getUpstreamProtocolsError,
  normalizeUpstreamProtocols,
  protocolsForFamily,
  protocolsForOpenAIMode,
  sanitizeUpstreamProtocols,
} from "./upstream-protocols";

describe("upstream protocols", () => {
  it.each([
    { input: undefined, expected: ["openai.chat"] },
    { input: null, expected: ["openai.chat"] },
    { input: [], expected: ["openai.chat"] },
    {
      input: [
        "anthropic.messages",
        "invalid",
        "anthropic.messages",
        "openai.chat",
      ],
      expected: ["anthropic.messages", "openai.chat"],
    },
  ])("normalizes $input", ({ input, expected }) => {
    expect(normalizeUpstreamProtocols(input)).toEqual(expected);
  });

  it("sanitizes without defaulting an explicit empty array", () => {
    expect(sanitizeUpstreamProtocols([])).toEqual([]);
  });

  it.each([
    {
      input: undefined,
      expected: {
        family: "openai",
        openAIMode: "chat",
        mixed: false,
        protocols: ["openai.chat"],
      },
    },
    {
      input: ["openai.chat"],
      expected: {
        family: "openai",
        openAIMode: "chat",
        mixed: false,
        protocols: ["openai.chat"],
      },
    },
    {
      input: ["openai.responses"],
      expected: {
        family: "openai",
        openAIMode: "responses",
        mixed: false,
        protocols: ["openai.responses"],
      },
    },
    {
      input: ["openai.chat", "openai.responses"],
      expected: {
        family: "openai",
        openAIMode: "chat_responses",
        mixed: false,
        protocols: ["openai.chat", "openai.responses"],
      },
    },
    {
      input: ["openai.responses", "openai.chat"],
      expected: {
        family: "openai",
        openAIMode: "chat_responses",
        mixed: false,
        protocols: ["openai.responses", "openai.chat"],
      },
    },
    {
      input: ["anthropic.messages"],
      expected: {
        family: "anthropic",
        openAIMode: null,
        mixed: false,
        protocols: ["anthropic.messages"],
      },
    },
    {
      input: ["openai.chat", "anthropic.messages"],
      expected: {
        family: null,
        openAIMode: null,
        mixed: true,
        protocols: ["openai.chat", "anthropic.messages"],
      },
    },
  ])("derives selection state for $input", ({ input, expected }) => {
    expect(getUpstreamProtocolSelection(input)).toEqual(expected);
  });

  it.each([
    { family: "openai" as const, expected: ["openai.chat"] },
    { family: "anthropic" as const, expected: ["anthropic.messages"] },
  ])("maps family $family to default protocols", ({ family, expected }) => {
    expect(protocolsForFamily(family)).toEqual(expected);
  });

  it.each([
    { mode: "chat" as const, expected: ["openai.chat"] },
    {
      mode: "chat_responses" as const,
      expected: ["openai.responses", "openai.chat"],
    },
    { mode: "responses" as const, expected: ["openai.responses"] },
  ])("maps OpenAI mode $mode to ordered protocols", ({ mode, expected }) => {
    expect(protocolsForOpenAIMode(mode)).toEqual(expected);
  });

  it("requires at least one protocol", () => {
    expect(getUpstreamProtocolsError([])).toBe(
      "external_endpoints.validation.supportedProtocolsRequired",
    );
    expect(getUpstreamProtocolsError(["openai.chat"])).toBe(true);
  });
});
