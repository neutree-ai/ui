import { Link } from "react-router-dom";
import { useEffectivePolicies } from "@/domains/gateway-policy/hooks/use-gateway-policies";
import {
  policyError,
  policyLink,
  policySummary,
  type RouteTarget,
} from "@/domains/gateway-policy/lib/policies";
import { Loader } from "@/foundation/components/Loader";

import { useTranslation } from "@/foundation/lib/i18n";
import { Section } from "@/foundation/scene/Section";

export function EffectivePoliciesCard(target: RouteTarget) {
  const { t } = useTranslation();
  const { groups, readWorkspace, error, isLoading } =
    useEffectivePolicies(target);
  return (
    <Section
      title={t("gateway_policies.title")}
      actions={
        readWorkspace && (
          <Link
            className="text-sm text-primary hover:underline"
            to={policyLink(target.workspace, target.kind, target.name)}
          >
            {t("gateway_policies.manage")} →
          </Link>
        )
      }
    >
      {isLoading ? (
        <Loader className="size-4" />
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {policyError(error, t)}
        </p>
      ) : (
        <div className="space-y-3 text-sm">
          {groups.length
            ? groups.map(({ stage, rows }) => (
                <div key={stage}>
                  <p className="font-medium">
                    {t(`gateway_policies.stages.${stage}`)}
                  </p>
                  {rows.map(({ scope, count, items }) => (
                    <div
                      key={scope}
                      className="flex flex-wrap gap-x-4 gap-y-1 py-1"
                    >
                      <span className="min-w-28 text-muted-foreground">
                        {t(`gateway_policies.scope.${scope}`)} · {count}
                      </span>
                      {items.length > 0 && (
                        <ol className="min-w-0 flex-1 list-inside list-decimal">
                          {items.map((item) => (
                            <li className="break-words" key={item.id}>
                              {item.id} · {policySummary(item, t)} ·{" "}
                              {t(
                                `gateway_policies.options.${item.fail_mode ?? "close"}`,
                              )}
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  ))}
                </div>
              ))
            : t("gateway_policies.empty")}
        </div>
      )}
    </Section>
  );
}
