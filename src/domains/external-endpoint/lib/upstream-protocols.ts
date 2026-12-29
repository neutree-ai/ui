import type { TFunction } from "i18next";
import type { UpstreamProtocol, UpstreamSpec } from "../types";
import { deriveUpstreamType } from "./derive-upstream-type";

const protocols = {
  "openai.chat": {
    labelKey: "external_endpoints.options.protocolOpenaiChat",
    path: "/chat/completions",
  },
  "openai.responses": {
    labelKey: "external_endpoints.options.protocolOpenaiResponses",
    path: "/responses",
  },
  "anthropic.messages": {
    labelKey: "external_endpoints.options.protocolAnthropicMessages",
    path: "/messages",
  },
};

/** What the select offers; a preset without a `labelKey` is labelled by its protocols. */
const presets: { ids: UpstreamProtocol[]; labelKey?: string }[] = [
  { ids: ["openai.chat"] },
  { ids: ["openai.responses"] },
  {
    ids: ["openai.chat", "openai.responses"],
    labelKey: "external_endpoints.options.protocolOpenaiChatResponses",
  },
  { ids: ["anthropic.messages"] },
];

/** The declared protocols; omitted, null or empty means OpenAI Chat. */
export function resolveUpstreamProtocols(
  declared?: readonly UpstreamProtocol[] | null,
): UpstreamProtocol[] {
  return declared?.length ? [...declared] : ["openai.chat"];
}

/** The protocols an upstream speaks: an internal endpoint always speaks OpenAI Chat. */
export const upstreamProtocols = (entry: UpstreamSpec | undefined) =>
  resolveUpstreamProtocols(
    deriveUpstreamType(entry) === "endpoint_ref"
      ? undefined
      : entry?.upstream?.supported_protocols,
  );

/** The preset declaring the same protocols in the same order, -1 when none does. */
const presetIndex = (ids: UpstreamProtocol[]) =>
  presets.findIndex(
    (preset) =>
      preset.ids.length === ids.length &&
      preset.ids.every((id, i) => id === ids[i]),
  );

function protocolLabel(ids: UpstreamProtocol[], t: TFunction) {
  const labelKey = presets[presetIndex(ids)]?.labelKey;
  if (labelKey) return t(labelKey);
  return ids
    .map((id) => (protocols[id] ? t(protocols[id].labelKey) : id))
    .join(" + ");
}

export function protocolOptions(
  value: UpstreamProtocol[] | null | undefined,
  t: TFunction,
) {
  const current = resolveUpstreamProtocols(value);
  const choices = presets.map((preset) => preset.ids);
  let index = presetIndex(current);
  if (index < 0) {
    index = choices.length;
    choices.push(current);
  }
  const options = choices.map((ids, position) => ({
    value: String(position),
    ids,
    label: protocolLabel(ids, t),
    subtitle: ids.map((id) => protocols[id]?.path ?? id).join(" · "),
  }));
  return { options, selectedOption: options[index] };
}

/** An external upstream's kind with its protocols: "External · OpenAI Chat". */
export const externalTypeLabel = (
  declared: UpstreamProtocol[] | null | undefined,
  t: TFunction,
) =>
  t("external_endpoints.options.upstreamTypeWithProtocol", {
    type: t("external_endpoints.options.upstreamTypeExternal"),
    protocol: protocolLabel(resolveUpstreamProtocols(declared), t),
  });
