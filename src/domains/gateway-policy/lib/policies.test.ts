import { createInstance } from "i18next";
import { expect, it } from "vitest";
import enUS from "@/locales/en-US.json";
import { emptyChain } from "./chain";
import { endpointPolicyPage } from "./policies";

const t = await createInstance().init({
  lng: "en-US",
  resources: { "en-US": { translation: enUS } },
});
const endpoints = Array.from({ length: 12 }, (_, i) => ({
  kind: i === 11 ? ("external-endpoint" as const) : ("endpoint" as const),
  name: `chat-${i}`,
  link: "",
  count: 1,
  chain: {
    ...emptyChain(),
    request: [
      {
        builtin: "header_modifier" as const,
        id: `tag-${i}`,
        fail_mode: "open" as const,
        config: { headers: [{ name: `X-Team-${i}`, value: "private-value" }] },
      },
    ],
  },
}));

it.each([
  " Chat-11 ",
  "external-endpoint",
  "External Endpoint",
  "TAG-11",
  "x-team-11",
])("searches beyond the first page for %s", (filter) => {
  expect(endpointPolicyPage(endpoints, filter, 1, t).visible).toEqual([
    endpoints[11],
  ]);
});

it("matches displayed policy types without exposing header values in search", () => {
  expect(endpointPolicyPage(endpoints, "Header Modifier", 1, t).total).toBe(12);
  expect(endpointPolicyPage(endpoints, "private-value", 1, t).total).toBe(0);
});

it("pages by endpoint and clamps a stale page after the last page disappears", () => {
  const last = endpointPolicyPage(endpoints, "", 2, t);
  expect(last).toMatchObject({ start: 11, end: 12, total: 12 });
  expect(last.visible.map(({ name }) => name)).toEqual(["chat-10", "chat-11"]);
  expect(endpointPolicyPage(endpoints.slice(0, 10), "", 2, t)).toMatchObject({
    current: 1,
    pages: 1,
    start: 1,
    end: 10,
  });
});
