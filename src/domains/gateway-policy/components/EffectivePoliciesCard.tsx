import { Link } from "react-router-dom";
import { useEffectivePolicies } from "@/domains/gateway-policy/hooks/use-gateway-policies";
import {
  effectiveCounts,
  policyLink,
  type RouteTarget,
} from "@/domains/gateway-policy/lib/policies";
import { Loader } from "@/foundation/components/Loader";
import { useHasWorkspacePermission } from "@/foundation/hooks/use-has-permission";
import { useTranslation } from "@/foundation/lib/i18n";
import { Section } from "@/foundation/scene/Section";

export function EffectivePoliciesCard(target: RouteTarget) {
  const { t } = useTranslation();
  const { data, error, isLoading } = useEffectivePolicies(target);
  const { allowed } = useHasWorkspacePermission(
    "gateway_policy:read",
    target.workspace,
  );
  const groups = data ? effectiveCounts(data.data) : [];
  return (
    <Section
      title={t("gateway_policies.title")}
      actions={
        allowed && (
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
          {error.message}
        </p>
      ) : (
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {groups.length
            ? groups.map(({ stage, counts }) => (
                <div key={stage}>
                  {t(`gateway_policies.stages.${stage}`)}{" "}
                  <span className="text-muted-foreground">
                    (
                    {counts
                      .map(
                        ({ scope, count }) =>
                          count + " " + t(`gateway_policies.scope.${scope}`),
                      )
                      .join(" · ")}
                    )
                  </span>
                </div>
              ))
            : t("gateway_policies.empty")}
        </div>
      )}
    </Section>
  );
}
