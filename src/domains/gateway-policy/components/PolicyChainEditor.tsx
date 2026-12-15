import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { Fragment, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSavePolicies } from "@/domains/gateway-policy/hooks/use-gateway-policies";
import {
  calloutView,
  stageCapacity,
  stages,
} from "@/domains/gateway-policy/lib/callout";
import type {
  PolicyChain,
  PolicyScope,
  Stage,
} from "@/domains/gateway-policy/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { Disclosure } from "@/foundation/scene/Disclosure";
import { CalloutSheet } from "./CalloutSheet";

type Props = {
  scope: PolicyScope;
  chain: PolicyChain;
  editable: boolean;
  title: string;
};

export function PolicyChainEditor({ scope, chain, editable, title }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<PolicyChain | null>(null);
  const [sheet, setSheet] = useState<{ stage: Stage; index: number } | null>(
    null,
  );
  const { save, reset, error, isLoading } = useSavePolicies(scope);
  const editing = editable && draft !== null;
  const current = editing ? draft : chain;
  const active = sheet ? (current[sheet.stage] ?? []) : [];
  const finish = () => {
    setDraft(null);
    reset();
  };
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        {editable &&
          (editing ? (
            <div className="flex gap-2">
              <Button variant="outline" disabled={isLoading} onClick={finish}>
                {t("buttons.cancel")}
              </Button>
              <Button disabled={isLoading} onClick={() => save(draft, finish)}>
                {t("buttons.save")}
              </Button>
            </div>
          ) : (
            <Button onClick={() => setDraft(chain)}>
              {t("gateway_policies.edit")}
            </Button>
          ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      {stages.map((stage) => {
        const items = current[stage] ?? [];
        const change = (index: number, to?: number) => {
          const next = items.slice();
          const [item] = next.splice(index, 1);
          if (to !== undefined) next.splice(to, 0, item);
          setDraft({ ...current, [stage]: next });
        };
        return (
          <Fragment key={stage}>
            {stage === "response" && (
              <h3 className="pt-2 text-sm font-medium">
                {t("gateway_policies.output")}
              </h3>
            )}
            <Disclosure
              defaultOpen
              title={
                <>
                  {t(`gateway_policies.stages.${stage}`)}{" "}
                  <span className="ml-2 text-muted-foreground tabular-nums">
                    {items.length} / {stageCapacity}
                  </span>
                </>
              }
              summary={t(`gateway_policies.hints.${stage}`)}
              actions={
                editing && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isLoading || items.length >= stageCapacity}
                    onClick={() => setSheet({ stage, index: items.length })}
                  >
                    <Plus />
                    {t("gateway_policies.add")}
                  </Button>
                )
              }
            >
              {!items.length && (
                <p className="text-sm text-muted-foreground">
                  {t("gateway_policies.empty")}
                </p>
              )}
              <ol className="divide-y">
                {items.map((item, index) => {
                  const view = calloutView(stage, item);
                  return (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1 space-y-1 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="break-all">
                            {index + 1}. {item.id}
                          </strong>
                          <Badge variant="secondary">
                            {t(`gateway_policies.options.${view.failMode}`)} ·{" "}
                            {view.timeout} ms
                          </Badge>
                          <span className="break-all font-mono text-xs">
                            {view.serviceUrl}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {t(`gateway_policies.options.${view.input}`)}
                          {view.stream &&
                            " · " +
                              t("gateway_policies.window", {
                                bytes: view.windowBytes,
                                wait: view.wait,
                              })}
                          {view.mutations.length > 0 &&
                            " · " +
                              t("gateway_policies.mutates", {
                                values: view.mutations
                                  .map((key) =>
                                    t(`gateway_policies.options.${key}`),
                                  )
                                  .join(", "),
                              })}
                        </p>
                      </div>
                      {editing && (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={isLoading || !index}
                            aria-label={t("gateway_policies.up", {
                              id: item.id,
                            })}
                            onClick={() => change(index, index - 1)}
                          >
                            <ArrowUp />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={isLoading || index === items.length - 1}
                            aria-label={t("gateway_policies.down", {
                              id: item.id,
                            })}
                            onClick={() => change(index, index + 1)}
                          >
                            <ArrowDown />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isLoading}
                            onClick={() => setSheet({ stage, index })}
                          >
                            {t("buttons.edit")}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive"
                            disabled={isLoading}
                            onClick={() => change(index)}
                          >
                            {t("gateway_policies.remove")}
                          </Button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </Disclosure>
          </Fragment>
        );
      })}
      {sheet && editing && (
        <CalloutSheet
          stage={sheet.stage}
          initial={active[sheet.index]}
          otherIds={active.filter((_, i) => i !== sheet.index).map((i) => i.id)}
          onClose={() => setSheet(null)}
          onApply={(item) => {
            const next = active.slice();
            next[sheet.index] = item;
            setDraft({ ...draft, [sheet.stage]: next });
            setSheet(null);
          }}
        />
      )}
    </section>
  );
}
