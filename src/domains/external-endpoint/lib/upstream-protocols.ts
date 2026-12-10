import type { UpstreamProtocol } from "../types";

export const DEFAULT_UPSTREAM_PROTOCOLS: UpstreamProtocol[] = ["openai.chat"];

type UpstreamProtocolFamily = "openai" | "anthropic";
type OpenAIProtocolMode = "chat" | "chat_responses" | "responses";

export const UPSTREAM_PROTOCOL_LABEL_KEYS: Record<UpstreamProtocol, string> = {
  "openai.chat": "external_endpoints.options.protocolOpenaiChat",
  "openai.responses": "external_endpoints.options.protocolOpenaiResponses",
  "anthropic.messages": "external_endpoints.options.protocolAnthropicMessages",
};

export const UPSTREAM_PROTOCOL_FAMILY_OPTIONS: {
  value: UpstreamProtocolFamily;
  labelKey: string;
}[] = [
  {
    value: "openai",
    labelKey: "external_endpoints.options.protocolFamilyOpenai",
  },
  {
    value: "anthropic",
    labelKey: "external_endpoints.options.protocolFamilyAnthropic",
  },
];

export const OPENAI_PROTOCOL_MODE_OPTIONS: {
  value: OpenAIProtocolMode;
  labelKey: string;
}[] = [
  {
    value: "chat",
    labelKey: "external_endpoints.options.protocolModeChat",
  },
  {
    value: "chat_responses",
    labelKey: "external_endpoints.options.protocolModeChatResponses",
  },
  {
    value: "responses",
    labelKey: "external_endpoints.options.protocolModeResponses",
  },
];

const validProtocols = new Set<UpstreamProtocol>(
  Object.keys(UPSTREAM_PROTOCOL_LABEL_KEYS) as UpstreamProtocol[],
);

export function sanitizeUpstreamProtocols(
  protocols: readonly unknown[] | null | undefined,
): UpstreamProtocol[] {
  if (!Array.isArray(protocols)) return [];

  const seen = new Set<UpstreamProtocol>();
  return protocols.filter((protocol): protocol is UpstreamProtocol => {
    if (
      typeof protocol !== "string" ||
      !validProtocols.has(protocol as UpstreamProtocol) ||
      seen.has(protocol as UpstreamProtocol)
    ) {
      return false;
    }
    seen.add(protocol as UpstreamProtocol);
    return true;
  });
}

export function normalizeUpstreamProtocols(
  protocols: readonly unknown[] | null | undefined,
): UpstreamProtocol[] {
  const sanitized = sanitizeUpstreamProtocols(protocols);
  return sanitized.length ? sanitized : [...DEFAULT_UPSTREAM_PROTOCOLS];
}

export function getUpstreamProtocolSelection(
  protocols: readonly unknown[] | null | undefined,
): {
  family: UpstreamProtocolFamily | null;
  openAIMode: OpenAIProtocolMode | null;
  mixed: boolean;
  protocols: UpstreamProtocol[];
} {
  const normalized = normalizeUpstreamProtocols(protocols);
  const hasChat = normalized.includes("openai.chat");
  const hasResponses = normalized.includes("openai.responses");
  const hasOpenAI = hasChat || hasResponses;
  const hasAnthropic = normalized.includes("anthropic.messages");

  if (hasOpenAI && hasAnthropic) {
    return {
      family: null,
      openAIMode: null,
      mixed: true,
      protocols: normalized,
    };
  }

  if (hasAnthropic) {
    return {
      family: "anthropic",
      openAIMode: null,
      mixed: false,
      protocols: normalized,
    };
  }

  const openAIMode: OpenAIProtocolMode =
    hasChat && hasResponses
      ? "chat_responses"
      : hasResponses
        ? "responses"
        : "chat";

  return {
    family: "openai",
    openAIMode,
    mixed: false,
    protocols: normalized,
  };
}

export function protocolsForFamily(
  family: UpstreamProtocolFamily,
): UpstreamProtocol[] {
  return family === "anthropic" ? ["anthropic.messages"] : ["openai.chat"];
}

export function protocolsForOpenAIMode(
  mode: OpenAIProtocolMode,
): UpstreamProtocol[] {
  switch (mode) {
    case "chat_responses":
      // Place Responses first so cross-protocol requests (e.g. Anthropic) convert to Responses by default.
      return ["openai.responses", "openai.chat"];
    case "responses":
      return ["openai.responses"];
    case "chat":
      return ["openai.chat"];
  }
}

export function getUpstreamProtocolsError(
  protocols: readonly UpstreamProtocol[] | null | undefined,
) {
  return protocols?.length
    ? true
    : "external_endpoints.validation.supportedProtocolsRequired";
}
