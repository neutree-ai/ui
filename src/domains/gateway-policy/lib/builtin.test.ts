import { expect, it } from "vitest";
import type { GuardrailConfig } from "@/domains/gateway-policy/types";
import {
  builtinErrors,
  builtinPayload,
  pasteKeywords,
  piiTypes,
} from "./builtin";

const base = { id: "Rule-1.v_2", fail_mode: "close" as const };
const guard = (config: GuardrailConfig) => ({
  ...base,
  builtin: "content_guardrail" as const,
  config,
});
const headers = (...names: string[]) => ({
  ...base,
  builtin: "header_modifier" as const,
  config: { headers: names.map((name) => ({ name, value: "" })) },
});

it.each([
  "Authorization",
  "X-Forwarded-For",
  "content-type",
  "x-Consumer-Id",
  "x-neutree-internal-a",
  "x-api-key",
  " X-A",
  "X name",
  "x".repeat(129),
])("rejects header %s", (name) => {
  expect(builtinErrors(headers(name)).name0).toBeDefined();
});
it("accepts empty header values and rejects duplicate names and injected lines", () => {
  const item = headers("X-A", "x-a", "X-B");
  item.config.headers[2].value = "abc\r\ndef";
  expect(builtinErrors(item)).toEqual({
    name1: "duplicateHeader",
    value2: "headerValue",
  });
});
it("measures prefix bytes and keeps significant whitespace", () => {
  const prefix = ` ${"€".repeat(1365)}`;
  const prompt = (prefix: string) => ({
    ...base,
    builtin: "system_prompt" as const,
    config: { prefix },
  });
  expect(builtinErrors(prompt(prefix))).toEqual({});
  expect(builtinPayload(prompt(prefix)).config).toEqual({ prefix });
  expect(builtinErrors(prompt(`${prefix}a`)).prefix).toBeDefined();
});
it("keeps global PII options before regional formats", () => {
  expect(piiTypes).toEqual(["email", "credit_card", "cn_phone", "cn_id_card"]);
});
it.each<[GuardrailConfig, string]>([
  [{}, "detection"],
  [{ keywords: ["a", "a"], keyword_action: "audit" }, "keyword1"],
  [{ keywords: [" "], keyword_action: "deny" }, "keyword0"],
  [{ keywords: ["é".repeat(33)], keyword_action: "deny" }, "keyword0"],
  [{ keywords: ["a"] }, "keyword_action"],
  [
    { keywords: ["a"], keyword_action: "deny", deny_message: "é".repeat(257) },
    "deny_message",
  ],
  [{ pii_types: ["cn_phone", "cn_phone"], pii_action: "mask" }, "pii_types"],
  [{ pii_types: ["email", "email"], pii_action: "mask" }, "pii_types"],
  [{ pii_types: ["cn_phone"] }, "pii_action"],
])("requires valid enabled groups %#", (config, field) => {
  expect(builtinErrors(guard(config))[field]).toBeDefined();
});

it.each(["audit", "deny"] as const)(
  "serializes only enabled %s settings",
  (keyword_action) => {
    const config = { keywords: [" A", "a", "A"], keyword_action };
    const item = {
      ...guard({
        ...config,
        deny_message: keyword_action === "deny" ? "" : "old",
        pii_action: "mask",
      }),
      direction: "both",
    };
    expect(builtinErrors(item)).toEqual({});
    expect(builtinPayload(item)).toEqual(guard(config));
  },
);

it("splits pasted keywords at the selection without losing adjacent rows or significant spaces", () => {
  expect(
    pasteKeywords(["first", "old", "last"], 1, " A\r\n\nbeta\n", 0, 3),
  ).toEqual(["first", " A", "beta", "last"]);
});
it("keeps overflow visible but blocks saving more than 32 keywords", () => {
  const keywords = Array.from({ length: 33 }, (_, i) => String(i));
  expect(
    builtinErrors(guard({ keywords, keyword_action: "audit" })).keywords,
  ).toBeDefined();
});
