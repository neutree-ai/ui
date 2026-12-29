import type {
  BuiltinItem,
  IntentItem,
  PolicyChain,
  PolicyScope,
  Stage,
} from "@/domains/gateway-policy/types";
import { calloutView } from "./callout";

export const stages: Stage[] = [
  "ingress",
  "request",
  "response",
  "response_stream",
];
export const directions = ["input", "output", "both"] as const;
export type Direction = (typeof directions)[number];
const targets: Record<Direction, Stage[]> = {
  input: ["request"],
  output: ["response", "response_stream"],
  both: ["request", "response", "response_stream"],
};
export function emptyChain(): PolicyChain {
  return { ingress: [], request: [], response: [], response_stream: [] };
}

function placements(chain: PolicyChain, item: BuiltinItem) {
  return stages.flatMap((stage) => {
    const index = chain[stage].findIndex(
      (entry) => entry.id === item.id && entry.builtin === item.builtin,
    );
    return index < 0 ? [] : [{ stage, index }];
  });
}

export function directionOf(chain: PolicyChain, item: BuiltinItem): Direction {
  const positions = placements(chain, item);
  return positions.length === 3
    ? "both"
    : positions[0].stage === "request"
      ? "input"
      : "output";
}

export type Positions = Partial<Record<Stage, number>>;

export type PositionRow = {
  stages: Stage[];
  ids: string[];
  defaultIndex: number;
};

export function builtinPositions(
  chain: PolicyChain,
  direction: Direction,
  initial?: BuiltinItem,
  slot?: Slot,
) {
  const previous = initial ? placements(chain, initial) : [];
  const rows: PositionRow[] = [];
  let hasOtherPrompt = false;
  for (const stage of targets[direction]) {
    const index = previous.find((p) => p.stage === stage)?.index;
    const others = chain[stage].filter((_, i) => i !== index);
    if (!others.length) continue;
    if (stage === "request")
      hasOtherPrompt = others.some((item) => item.builtin === "system_prompt");
    const ids = others.map((item) => item.id);
    const defaultIndex = index ?? slot?.positions[stage] ?? ids.length;
    const response = rows.find((row) => row.stages[0] === "response");
    if (
      stage === "response_stream" &&
      slot?.lane !== "response" &&
      slot?.lane !== "response_stream" &&
      response &&
      response.defaultIndex === defaultIndex &&
      response.ids.length === ids.length &&
      response.ids.every((id, i) => id === ids[i])
    ) {
      response.stages.push(stage);
    } else {
      rows.push({ stages: [stage], ids, defaultIndex });
    }
  }
  const split = rows.some(
    (row) => row.stages.length === 1 && row.stages[0] !== "request",
  );
  const branches = split
    ? targets.output.map(
        (stage) =>
          rows.find((row) => row.stages[0] === stage) ?? {
            stages: [stage],
            ids: [],
            defaultIndex: 0,
          },
      )
    : [];
  return {
    rows: split ? rows.filter((row) => row.stages[0] === "request") : rows,
    branches,
    hasOtherPrompt,
  };
}

export function insertPolicy(
  entries: IntentItem[],
  item: IntentItem,
  index?: number,
  to = index ?? entries.length,
) {
  const next = entries.filter((_, i) => i !== index);
  next.splice(to, 0, item);
  return next;
}

export function placeBuiltin(
  chain: PolicyChain,
  item: BuiltinItem,
  direction: Direction,
  initial?: BuiltinItem,
  positions: Positions = {},
) {
  const next = { ...chain };
  const required =
    targets[item.builtin === "content_guardrail" ? direction : "input"];
  const previous = initial ? placements(chain, initial) : [];
  for (const stage of stages) {
    const index = previous.find((p) => p.stage === stage)?.index;
    const entries = chain[stage];
    const collision = entries.find(
      (entry, i) => i !== index && entry.id === item.id,
    );
    if (required.includes(stage)) {
      if (collision) return { error: "collision", stage } as const;
      next[stage] = insertPolicy(entries, item, index, positions[stage]);
    } else {
      if (collision?.builtin === item.builtin)
        return { error: "identity", stage } as const;
      if (index !== undefined)
        next[stage] = entries.filter((_, i) => i !== index);
    }
  }
  return { chain: next } as const;
}

export function removePolicy(chain: PolicyChain, stage: Stage, index: number) {
  const item = chain[stage][index];
  const next = { ...chain };
  for (const pos of item.builtin
    ? placements(chain, item)
    : [{ stage, index }]) {
    next[pos.stage] = chain[pos.stage].filter((_, i) => i !== pos.index);
  }
  return next;
}

export type Lane = Stage | "output";
export type Slot = { lane: Lane; positions: Positions };

export function insertionSlot(lane: Lane, index: number): Slot {
  return {
    lane,
    positions:
      lane === "output"
        ? { response: index, response_stream: index }
        : { [lane]: index },
  };
}

export function movePolicy(
  chain: PolicyChain,
  lane: Lane,
  index: number,
  to: number,
) {
  const next = { ...chain };
  for (const stage of lane === "output" ? targets.output : [lane]) {
    next[stage] = insertPolicy(chain[stage], chain[stage][index], index, to);
  }
  return next;
}

export function sameOrder(chain: PolicyChain, original: PolicyChain) {
  return stages.every(
    (stage) =>
      chain[stage].length === original[stage].length &&
      chain[stage].every((item, i) => item.id === original[stage][i].id),
  );
}

function policyRow(chain: PolicyChain, stage: Stage, index: number) {
  const item = chain[stage][index];
  const direction = item.builtin ? directionOf(chain, item) : null;
  return {
    item,
    stage,
    index,
    direction,
    key: item.builtin
      ? `builtin:${item.builtin}:${item.id}`
      : `custom:${stage}:${item.id}`,
    isBuiltin: !!item.builtin,
    typeKey: item.builtin ?? ("custom" as const),
    linked: direction === "both" || direction === "output",
    view: item.builtin ? null : calloutView(stage, item),
    editor: item.builtin
      ? { builtin: item.builtin, initial: item }
      : { stage, index, initial: item },
    failMode: item.fail_mode ?? "close",
  };
}

export function policyCards(chain: PolicyChain) {
  const seen = new Set<string>();
  return stages.flatMap((stage) =>
    chain[stage].flatMap((_, index) => {
      const row = policyRow(chain, stage, index);
      if (seen.has(row.key)) return [];
      seen.add(row.key);
      return [row];
    }),
  );
}

export type ParentChain = {
  scope: "global" | "workspace";
  chain: PolicyChain;
};

export function executionFlow(
  chain: PolicyChain,
  scope: PolicyScope,
  parents: ParentChain[] = [],
) {
  const sources = [...parents, { scope: scope.scope_type, chain }];
  const has = (stage: Stage) =>
    sources.some((source) => source.chain[stage].length > 0);
  const hasOutput = has("response") || has("response_stream");
  const mergeable =
    hasOutput &&
    [...parents.map((parent) => parent.chain), chain].every(
      ({ response, response_stream }) =>
        response.length === response_stream.length &&
        response.every(
          (item, i) =>
            item.builtin === "content_guardrail" &&
            response_stream[i].builtin === item.builtin &&
            response_stream[i].id === item.id,
        ),
    );
  const section = (lane: Lane) => {
    const stage = lane === "output" ? "response" : lane;
    const nodes = sources.flatMap((source) =>
      source.chain[stage].map((_, index) => {
        const row = policyRow(source.chain, stage, index);
        return {
          ...row,
          source: source.scope,
          local: source.scope === scope.scope_type,
          identity: `${source.scope}:${row.key}`,
        };
      }),
    );
    return { lane, nodes, localCount: chain[stage].length };
  };
  return {
    inputs: targetsForInput.filter(has).map(section),
    outputs: !hasOutput
      ? []
      : mergeable
        ? [section("output")]
        : targets.output.map(section),
    mergeable,
  };
}

const targetsForInput: Stage[] = ["ingress", "request"];

export function policyCount(chain: PolicyChain) {
  return policyCards(chain).length;
}

export function suggestBuiltinId(
  chain: PolicyChain,
  builtin: BuiltinItem["builtin"],
) {
  const used = new Set(
    stages.flatMap((stage) => chain[stage].map((item) => item.id)),
  );
  // empty-value-ok: kebab-case policy id separator
  const base = builtin.replaceAll("_", "-");
  let n = 1;
  while (used.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}
