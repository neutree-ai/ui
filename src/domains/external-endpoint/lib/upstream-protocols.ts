import type { TFunction } from "i18next";
import type { UpstreamProtocol, UpstreamSpec } from "../types";
import { deriveUpstreamType } from "./derive-upstream-type";
import { resolveUpstreamProtocols } from "./get-upstream-model-request";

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

const presets: UpstreamProtocol[][] = [
  ["openai.chat"],
  ["openai.responses"],
  ["openai.chat", "openai.responses"],
  ["anthropic.messages"],
];

function protocolLabel(ids: UpstreamProtocol[], t: TFunction) {
  if (
    ids.length === 2 &&
    ids[0] === "openai.chat" &&
    ids[1] === "openai.responses"
  ) {
    return t("external_endpoints.options.protocolOpenaiChatResponses");
  }
  return ids
    .map((id) => (protocols[id]?.labelKey ? t(protocols[id].labelKey) : id))
    .join(" + ");
}

export function protocolOptions(
  value: UpstreamProtocol[] | null | undefined,
  t: TFunction,
) {
  const current = resolveUpstreamProtocols(value);
  const choices = [...presets];
  let index = choices.findIndex(
    (ids) =>
      ids.length === current.length && ids.every((id, i) => id === current[i]),
  );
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

export function upstreamTypeSummary(
  entry: UpstreamSpec | undefined,
  t: TFunction,
  scene: "form" | "show",
) {
  const internal =
    scene === "form"
      ? deriveUpstreamType(entry) === "endpoint_ref"
      : !!entry?.endpoint_ref;
  if (internal)
    return scene === "form"
      ? t("external_endpoints.options.upstreamTypeEndpointRef")
      : t("external_endpoints.options.upstreamTypeInternal");
  return t("external_endpoints.options.upstreamTypeWithProtocol", {
    type: t("external_endpoints.options.upstreamTypeExternal"),
    protocol: protocolLabel(
      resolveUpstreamProtocols(entry?.upstream?.supported_protocols),
      t,
    ),
  });
}
