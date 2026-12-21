import { expect, it } from "vitest";
import type { BuiltinItem } from "@/domains/gateway-policy/types";
import {
  directionOf,
  emptyChain,
  movePolicy,
  placeBuiltin,
  policyCards,
  policyCount,
  removePolicy,
  suggestBuiltinId,
} from "./chain";
import { saveRequest } from "./policies";

const guard: BuiltinItem = {
  id: "safe",
  builtin: "content_guardrail",
  fail_mode: "close",
  config: { keywords: ["secret"], keyword_action: "deny" },
};
const call = (id: string) => ({
  id,
  url: "https://example.org",
  fail_mode: "open" as const,
});
const mixed = {
  ...emptyChain(),
  request: [call("a"), guard, call("b")],
  response: [call("safe2"), guard],
  response_stream: [guard, call("a")],
};

it("preserves independent order on reopen, rename and single-stage move", () => {
  const initial = { ...guard };
  const renamed = { ...guard, id: "new" };
  const direction = directionOf(mixed, initial);
  const next = placeBuiltin(mixed, renamed, direction, initial).chain;
  if (!next) throw new Error("rename failed");
  const moved = movePolicy(next, "response", 1, 0);
  const { values } = saveRequest({ scope_type: "global" }, moved);
  expect(values?.chain).toEqual({
    ...mixed,
    request: [call("a"), renamed, call("b")],
    response: [renamed, call("safe2")],
    response_stream: [renamed, call("a")],
  });
});

it("removes obsolete stages, keeps retained positions and appends new placements", () => {
  const output = placeBuiltin(mixed, guard, "output", guard).chain;
  if (!output) throw new Error("edit failed");
  expect(output).toEqual({ ...mixed, request: [call("a"), call("b")] });
  expect(placeBuiltin(output, guard, "both", guard).chain?.request).toEqual([
    call("a"),
    call("b"),
    guard,
  ]);
  expect(removePolicy(output, "response", 1)).toEqual({
    ...output,
    response: [call("safe2")],
    response_stream: [call("a")],
  });
});

it.each([
  { chain: { ...emptyChain(), request: [guard] }, error: "identity" },
  {
    chain: { ...emptyChain(), response_stream: [call("safe")] },
    error: "collision",
  },
  {
    chain: { ...emptyChain(), response_stream: ["1", "2", "3", "4"].map(call) },
    error: "full",
  },
])("rejects $error without adding half the output pair", ({ chain, error }) => {
  expect(placeBuiltin(chain, guard, "output").error).toBe(error);
  expect(chain.response).toEqual([]);
});

it("edits at capacity and leaves a same-name custom callout in another stage alone", () => {
  const chain = {
    ...emptyChain(),
    request: [guard, call("a"), call("b"), call("c")],
    response: [call("safe")],
  };
  expect(placeBuiltin(chain, guard, "input", guard).chain).toEqual(chain);
  expect(removePolicy(chain, "request", 0).response).toEqual(chain.response);
});

it("deduplicates multi-stage built-ins into logical cards and suggests collision-free IDs", () => {
  const cards = policyCards(mixed);
  expect(policyCount(mixed)).toBe(5);
  expect(cards.map((c) => [c.item.id, c.direction])).toEqual([
    ["a", null],
    ["safe", "both"],
    ["b", null],
    ["safe2", null],
    ["a", null],
  ]);
  const taken = {
    ...emptyChain(),
    request: [call("content-guardrail-1")],
    response: [call("content-guardrail-2")],
  };
  expect(suggestBuiltinId(taken, "content_guardrail")).toBe(
    "content-guardrail-3",
  );
  expect(suggestBuiltinId(taken, "header_modifier")).toBe("header-modifier-1");
});
