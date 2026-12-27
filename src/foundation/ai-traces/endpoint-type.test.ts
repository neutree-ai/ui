import type { TFunction } from "i18next";
import { expect, it } from "vitest";
import { endpointNameOptions, endpointTypeLabel } from "./endpoint-type";

const t = ((key: string) => key) as TFunction;

it.each([
  ["endpoint", "ai_traces.endpointTypes.endpoint"],
  ["external-endpoint", "ai_traces.endpointTypes.externalEndpoint"],
  // A type the UI does not know stays as the access log recorded it.
  ["gateway", "gateway"],
  [undefined, ""],
])("endpointTypeLabel(%s) -> %s", (type, label) => {
  expect(endpointTypeLabel(type, t)).toBe(label);
});

it("tags each endpoint option with the name of its type", () => {
  expect(
    endpointNameOptions([{ name: "qwen", type: "external-endpoint" }], t),
  ).toEqual([
    { value: "qwen", tag: "ai_traces.endpointTypes.externalEndpoint" },
  ]);
  expect(endpointNameOptions(undefined, t)).toEqual([]);
});
