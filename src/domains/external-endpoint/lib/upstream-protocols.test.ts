import type { TFunction } from "i18next";
import { expect, it } from "vitest";
import { makeUpstream } from "../testing/fixtures";
import {
  protocolOptions,
  resolveUpstreamProtocols,
  upstreamProtocols,
} from "./upstream-protocols";

const t = ((key: string, args?: { protocol: string }) =>
  args?.protocol ?? key) as TFunction;
const chat = "openai.chat";
const responses = "openai.responses";
const messages = "anthropic.messages" as const;

it.each([{ value: undefined }, { value: null }, { value: [] }])(
  "resolves $value to Chat without a custom option",
  ({ value }) => {
    expect(resolveUpstreamProtocols(value)).toEqual([chat]);
    const { options, selectedOption } = protocolOptions(value, t);
    expect(options).toHaveLength(4);
    expect(selectedOption.ids).toEqual([chat]);
  },
);

it.each([
  { ids: [chat], path: "/chat/completions", count: 4 },
  { ids: [responses], path: "/responses", count: 4 },
  { ids: [chat, responses], path: "/chat/completions · /responses", count: 4 },
  { ids: [messages], path: "/messages", count: 4 },
  { ids: [responses, chat], path: "/responses · /chat/completions", count: 5 },
  { ids: [chat, messages], path: "/chat/completions · /messages", count: 5 },
] as const)("keeps the declared order of $ids", ({ ids, path, count }) => {
  const { options, selectedOption } = protocolOptions([...ids], t);
  expect(options).toHaveLength(count);
  expect(selectedOption).toMatchObject({ ids, subtitle: path });
});

it.each([
  { name: "an internal endpoint", entry: { endpoint_ref: "" }, ids: [chat] },
  { name: "an external URL", entry: {}, ids: [messages] },
])("resolves the protocols of $name", ({ entry, ids }) => {
  const upstream = { url: "", supported_protocols: [messages] };
  expect(upstreamProtocols(makeUpstream({ upstream, ...entry }))).toEqual(ids);
});
