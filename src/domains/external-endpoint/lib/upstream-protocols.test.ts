import type { TFunction } from "i18next";
import { expect, it } from "vitest";
import { makeUpstream } from "../testing/fixtures";
import { resolveUpstreamProtocols } from "./get-upstream-model-request";
import { protocolOptions, upstreamTypeSummary } from "./upstream-protocols";

const t = ((key: string, args?: { protocol: string }) =>
  args?.protocol ?? key) as TFunction;
const chat = "openai.chat";
const responses = "openai.responses";
const messages = "anthropic.messages";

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

it("treats a pending internal selection as internal only in the form", () => {
  const row = makeUpstream({ endpoint_ref: "" });
  expect(upstreamTypeSummary(row, t, "form")).toBe(
    "external_endpoints.options.upstreamTypeEndpointRef",
  );
  expect(upstreamTypeSummary(row, t, "show")).toContain("protocolOpenaiChat");
});
