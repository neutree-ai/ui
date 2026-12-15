import type { AITrace } from "@/foundation/ai-traces/ai-traces";

type Execution = {
  policy_id: string;
  stage: string;
  outcome: "allow" | "deny" | "error_open" | "error_close";
  degraded?: boolean;
  first_revision?: string;
  last_revision?: string;
  revision_changed?: boolean;
};

export function policySummary(policy: AITrace["policy"]) {
  const { audit_tags, ...records } = policy ?? {};
  const executions = Object.entries(records).map(([key, value]) => {
    const event = value as Execution;
    return {
      key,
      id: event.policy_id,
      stage: event.stage,
      outcome: event.outcome,
      degraded: event.degraded,
      changed: event.revision_changed,
      revision: event.revision_changed
        ? [event.first_revision, event.last_revision].join(" → ")
        : event.first_revision,
      variant:
        event.outcome === "allow"
          ? ("default" as const)
          : event.outcome === "error_open"
            ? ("secondary" as const)
            : ("destructive" as const),
    };
  });
  const tags = Object.entries(
    (audit_tags ?? {}) as Record<string, Record<string, string>>,
  ).map(([id, values]) => ({
    id,
    summary: Object.entries(values)
      .map(([key, value]) => `${key}=${value}`)
      .join(" · "),
  }));
  return { executions, tags };
}
