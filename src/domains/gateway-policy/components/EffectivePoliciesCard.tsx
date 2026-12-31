import { Link, useLocation } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

function ManageLink({ target }: { target: RouteTarget }) {
  const { t } = useTranslation();
  const location = useLocation();
  return (
    <Link
      className="text-sm text-primary hover:underline"
      to={policyLink(target.workspace, target.kind, target.name)}
      state={{
        back: {
          to: `${location.pathname}${location.search}`,
          label: target.name,
        },
      }}
    >
      {t("gateway_policies.manage")} →
    </Link>
  );
}

export function EffectivePoliciesCard(target: RouteTarget) {
  const { t } = useTranslation();
  const { groups, readWorkspace, error, isLoading, retryScope } =
    useEffectivePolicies(target);
  return (
    <Section
      title={t("gateway_policies.title")}
      actions={readWorkspace && <ManageLink target={target} />}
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
            ? groups.map(({ scope, status, stageEntries, cards }) => (
                <div key={scope} className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium">
                      {t(`gateway_policies.scope.${scope}`)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {status === "ready"
                        ? t("gateway_policies.policyCount", {
                            count: cards.length,
                          })
                        : stageEntries
                            .map(
                              ({ stage, count }) =>
                                `${t(`gateway_policies.stages.${stage}`)} ${count}`,
                            )
                            .join(" · ")}
                    </span>
                  </div>
                  {status === "ready" ? (
                    <ul className="space-y-1.5 pl-1">
                      {cards.map((card) => {
                        const summary = policySummary(card.item, t, {
                          includeType: false,
                        });
                        const timingLabel = card.direction
                          ? t(`gateway_policies.options.${card.direction}`)
                          : t(`gateway_policies.stages.${card.stage}`);
                        return (
                          <li
                            key={card.key}
                            className="flex flex-wrap items-center gap-x-2 gap-y-1"
                          >
                            <Badge variant="outline">
                              {t(`gateway_policies.scope.${scope}`)}
                            </Badge>
                            <Badge
                              variant={card.isBuiltin ? "default" : "outline"}
                            >
                              {t(`gateway_policies.types.${card.typeKey}`)}
                            </Badge>
                            <span className="break-all font-medium">
                              {card.item.id}
                            </span>
                            <Badge variant="secondary">{timingLabel}</Badge>
                            {summary && (
                              <span className="text-muted-foreground">
                                {summary}
                              </span>
                            )}
                            <span className="text-xs text-muted-foreground">
                              {t(`gateway_policies.options.${card.failMode}`)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>
                        {t(`gateway_policies.detailStatus.${status}`)}
                      </span>
                      {(status === "error" || status === "unavailable") && (
                        <Button
                          variant="link"
                          size="sm"
                          className="h-auto p-0 text-xs"
                          onClick={() => retryScope(scope)}
                        >
                          {t("gateway_policies.retryDetails")}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ))
            : t("gateway_policies.empty")}
        </div>
      )}
    </Section>
  );
}
