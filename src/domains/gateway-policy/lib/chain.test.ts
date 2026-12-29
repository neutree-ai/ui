import { expect, it } from "vitest";
import type { BuiltinItem } from "@/domains/gateway-policy/types";
import {
  builtinPositions,
  directionOf,
  emptyChain,
  executionFlow,
  insertionSlot,
  movePolicy,
  placeBuiltin,
  policyCards,
  policyCount,
  removePolicy,
  sameOrder,
  suggestBuiltinId,
} from "./chain";
import { configuredRouteTargets, saveRequest, targetOptions } from "./policies";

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

it.each([
  { to: 0, expected: ["new", "a", "b"] },
  { to: 1, expected: ["a", "new", "b"] },
  { to: 2, expected: ["a", "b", "new"] },
])(
  "inserts or renames at position $to without counting the original twice",
  ({ to, expected }) => {
    const item = { ...guard, id: "new" };
    const created = placeBuiltin(
      { ...emptyChain(), request: [call("a"), call("b")] },
      item,
      "input",
      undefined,
      { request: to },
    );
    const edited = placeBuiltin(mixed, item, "both", guard, {
      request: to,
      response: 0,
      response_stream: 1,
    });
    for (const result of [created, edited])
      expect(result.chain?.request.map((entry) => entry.id)).toEqual(expected);
    expect(edited.chain?.response).toEqual([item, call("safe2")]);
    expect(edited.chain?.response_stream).toEqual([call("a"), item]);
  },
);

const a = call("a");
const b = call("b");
it.each([
  {
    response: [a, b],
    stream: [a, b],
    initial: undefined,
    expected: [["response", "response_stream"]],
  },
  {
    response: [a, guard],
    stream: [a, guard],
    initial: guard,
    expected: [["response", "response_stream"]],
  },
  {
    response: [a, guard],
    stream: [guard, a],
    initial: guard,
    expected: [["response"], ["response_stream"]],
  },
  {
    response: [a, b],
    stream: [b, a],
    initial: undefined,
    expected: [["response"], ["response_stream"]],
  },
  {
    response: [guard],
    stream: [b, guard],
    initial: guard,
    expected: [["response"], ["response_stream"]],
  },
  { response: [guard], stream: [guard], initial: guard, expected: [] },
])(
  "offers one output position only for matching neighbors and placement %#",
  ({ response, stream, initial, expected }) => {
    const chain = { ...emptyChain(), response, response_stream: stream };
    const { rows, branches } = builtinPositions(chain, "output", initial);
    expect([...rows, ...branches].map((row) => row.stages)).toEqual(expected);
  },
);

it("keeps request above the fork and the peer-free branch stationary", () => {
  const { rows, branches } = builtinPositions(
    { ...emptyChain(), request: [a], response: [b] },
    "both",
  );
  expect(rows.map((row) => row.stages)).toEqual([["request"]]);
  expect(branches.map((row) => row.ids)).toEqual([["b"], []]);
});

const second = { ...guard, id: "second" };
const common = {
  ...emptyChain(),
  response: [guard, second],
  response_stream: [guard, second],
};
const globalScope = { scope_type: "global" } as const;
it.each([
  { chain: emptyChain(), lanes: [] },
  { chain: common, lanes: ["output"] },
  {
    chain: { ...common, response_stream: [second, guard] },
    lanes: ["response", "response_stream"],
  },
  {
    chain: { ...emptyChain(), response: [a], response_stream: [a] },
    lanes: ["response", "response_stream"],
  },
  {
    chain: { ...emptyChain(), response_stream: [b] },
    lanes: ["response", "response_stream"],
  },
])("combines only ordered linked guardrails %#", ({ chain, lanes }) => {
  expect(
    executionFlow(chain, globalScope).outputs.map((section) => section.lane),
  ).toEqual(lanes);
});

it("merges matching output branches automatically", () => {
  const original = { ...common, response_stream: [second, guard] };
  const draft = movePolicy(original, "response_stream", 0, 1);
  expect(executionFlow(draft, globalScope).outputs.map((s) => s.lane)).toEqual([
    "output",
  ]);
});

it("keeps parent positions out of local indices and distinguishes same-name policies across scopes", () => {
  const flow = executionFlow(
    { ...common, request: [guard] },
    { scope_type: "workspace", workspace: "w" },
    [{ scope: "global", chain: mixed }],
  );
  expect(flow.outputs.map((s) => s.lane)).toEqual([
    "response",
    "response_stream",
  ]);
  const [request] = flow.inputs;
  expect(request.localCount).toBe(1);
  expect(request.nodes.map((n) => [n.source, n.index])).toEqual([
    ["global", 0],
    ["global", 1],
    ["global", 2],
    ["workspace", 0],
  ]);
  expect(request.nodes[1].identity).not.toBe(request.nodes[3].identity);
});

it.each(["output", "response_stream"] as const)(
  "moves and restores the selected lane %s",
  (lane) => {
    const moved = movePolicy(common, lane, 0, 1);
    expect(moved.response_stream).toEqual([second, guard]);
    expect(moved.response).toEqual(
      lane === "output" ? [second, guard] : [guard, second],
    );
    expect(sameOrder(moved, common)).toBe(false);
    expect(sameOrder(movePolicy(moved, lane, 1, 0), common)).toBe(true);
  },
);

it.each(["output", "response"] as const)(
  "inserts a guardrail at the chosen %s slot",
  (lane) => {
    const slot = insertionSlot(lane, 1);
    const created = { ...guard, id: "new" };
    const result = placeBuiltin(
      common,
      created,
      "output",
      undefined,
      slot.positions,
    );
    expect(result.chain?.response).toEqual([guard, created, second]);
    expect(result.chain?.response_stream).toEqual(
      lane === "output" ? [guard, created, second] : [guard, second, created],
    );
    const { branches } = builtinPositions(common, "output", undefined, slot);
    expect(branches).toHaveLength(lane === "output" ? 0 : 2);
  },
);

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
])("rejects $error without adding half the output pair", ({ chain, error }) => {
  expect(placeBuiltin(chain, guard, "output").error).toBe(error);
  expect(chain.response).toEqual([]);
});

it("allows more than four items in a stage and leaves a same-name custom callout in another stage alone", () => {
  const chain = {
    ...emptyChain(),
    request: [guard, call("a"), call("b"), call("c"), call("d")],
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

it("searches names and prioritizes direct policies only within the matching target kind", () => {
  const rows = ["Alpha", "Beta", "Gamma"].map((name) => ({
    metadata: { name },
  }));
  const counts = new Map([
    ["endpoint/Gamma", 1],
    ["external-endpoint/Beta", 2],
  ]);
  expect(
    targetOptions("endpoint", rows, counts, " A ").map((o) => o.name),
  ).toEqual(["Gamma", "Alpha", "Beta"]);
  expect(targetOptions("external-endpoint", rows, counts, "ET")).toMatchObject([
    { name: "Beta", count: 2 },
  ]);
});

it("lists configured route targets with logical chains and stable kind ordering", () => {
  const rows = [
    {
      scope_type: "route" as const,
      workspace: "prod",
      target_kind: "external-endpoint" as const,
      target_name: "zeta",
      id: 2,
      chain: { ...emptyChain(), request: [call("external")] },
      created_at: "",
      updated_at: "",
    },
    {
      scope_type: "route" as const,
      workspace: "prod",
      target_kind: "endpoint" as const,
      target_name: "beta",
      id: 1,
      chain: { ...emptyChain(), request: [guard] },
      created_at: "",
      updated_at: "",
    },
  ];
  const result = configuredRouteTargets(rows, "prod");
  expect(result.items.map((item) => `${item.kind}/${item.name}`)).toEqual([
    "endpoint/beta",
    "external-endpoint/zeta",
  ]);
  expect(result.items[0].chain.request[0]).toEqual(guard);
  expect(result.counts.get("endpoint/beta")).toBe(1);
});
