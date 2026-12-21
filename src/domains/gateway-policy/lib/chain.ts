import type {
  BuiltinItem,
  PolicyChain,
  Stage,
} from "@/domains/gateway-policy/types";
import { calloutView } from "./callout";

export const stages: Stage[] = [
  "ingress",
  "request",
  "response",
  "response_stream",
];
export const stageCapacity = 4;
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

export function availability(chain: PolicyChain, initial?: BuiltinItem) {
  const occupied = initial ? placements(chain, initial) : [];
  const full = stages.filter(
    (stage) =>
      chain[stage].length >= stageCapacity &&
      !occupied.some((p) => p.stage === stage),
  );
  const available = directions.filter((direction) =>
    targets[direction].every((stage) => !full.includes(stage)),
  );
  return { full, available };
}

export function placeBuiltin(
  chain: PolicyChain,
  item: BuiltinItem,
  direction: Direction,
  initial?: BuiltinItem,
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
      if (index === undefined && entries.length >= stageCapacity)
        return { error: "full", stage } as const;
      next[stage] = entries.slice();
      next[stage][index ?? entries.length] = item;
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

export function movePolicy(
  chain: PolicyChain,
  stage: Stage,
  index: number,
  to: number,
) {
  const items = chain[stage].slice();
  const [item] = items.splice(index, 1);
  items.splice(to, 0, item);
  return { ...chain, [stage]: items };
}

export function policyRow(chain: PolicyChain, stage: Stage, index: number) {
  const item = chain[stage][index];
  const positions = item.builtin ? placements(chain, item) : [];
  return {
    positions,
    view: item.builtin ? null : calloutView(stage, item),
    editor: item.builtin
      ? { builtin: item.builtin, initial: item }
      : { stage, index, initial: item },
    linked: positions.length > 1 && positions[0].stage !== stage,
    failMode: item.fail_mode ?? "close",
  };
}

export function policyCards(chain: PolicyChain) {
  return stages.flatMap((stage) =>
    chain[stage].flatMap((item, index) => {
      const row = policyRow(chain, stage, index);
      if (row.linked) return [];
      const direction: Direction | null = item.builtin
        ? item.builtin === "content_guardrail"
          ? directionOf(chain, item)
          : "input"
        : null;
      return [
        {
          key: item.builtin
            ? `builtin:${item.builtin}:${item.id}`
            : `custom:${stage}:${item.id}`,
          item,
          stage,
          index,
          direction,
          isBuiltin: Boolean(item.builtin),
          typeKey: item.builtin ?? ("custom" as const),
          hasAuditHint: item.builtin === "content_guardrail",
          ...row,
        },
      ];
    }),
  );
}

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
  const base = builtin.replaceAll("_", "-");
  let n = 1;
  while (used.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

export function capacityHints(chain: PolicyChain, kind: BuiltinItem["builtin"]) {
  const targetStages =
    kind === "content_guardrail"
      ? stages.filter((stage) => stage !== "ingress")
      : (["request"] as const);
  return targetStages
    .filter((stage) => chain[stage].length >= stageCapacity - 1)
    .map((stage) => ({ stage, count: chain[stage].length }));
}
