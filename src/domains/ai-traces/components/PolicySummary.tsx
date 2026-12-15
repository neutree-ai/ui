import { Badge } from "@/components/ui/badge";
import { policySummary } from "@/domains/ai-traces/lib/policy";
import type { AITrace } from "@/foundation/ai-traces/ai-traces";
import { useTranslation } from "@/foundation/lib/i18n";

export function PolicySummary({ policy }: { policy: AITrace["policy"] }) {
  const { t } = useTranslation();
  const { executions, tags } = policySummary(policy);
  if (!executions.length && !tags.length) return null;
  return (
    <section className="space-y-2 break-all text-xs">
      <h3 className="text-sm font-medium">{t("ai_traces.policy.title")}</h3>
      {executions.map(
        ({ key, id, stage, outcome, variant, degraded, changed, revision }) => (
          <div className="flex flex-wrap items-center gap-2" key={key}>
            <Badge variant={variant}>{t(`ai_traces.policy.${outcome}`)}</Badge>
            <span>{t(`gateway_policies.stages.${stage}`)}</span>
            <code>{id}</code>
            {degraded && (
              <Badge variant="outline">{t("ai_traces.policy.degraded")}</Badge>
            )}
            {revision && (
              <span className="text-muted-foreground">
                {t(
                  changed
                    ? "ai_traces.policy.changed"
                    : "ai_traces.policy.revision",
                  { revision },
                )}
              </span>
            )}
          </div>
        ),
      )}
      {tags.map(({ id, summary }) => (
        <p key={id} className="text-muted-foreground">
          {t("ai_traces.policy.tags", { id })} {summary}
        </p>
      ))}
    </section>
  );
}
