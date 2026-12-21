import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { Fragment, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useSavePolicies } from "@/domains/gateway-policy/hooks/use-gateway-policies";
import { calloutView } from "@/domains/gateway-policy/lib/callout";
import {
  availability,
  movePolicy,
  policyRow,
  removePolicy,
  stageCapacity,
  stages,
} from "@/domains/gateway-policy/lib/chain";
import {
  policyError,
  policySummary,
} from "@/domains/gateway-policy/lib/policies";
import type {
  BuiltinItem,
  ExternalCallout,
  PolicyChain,
  PolicyScope,
  Stage,
} from "@/domains/gateway-policy/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { Disclosure } from "@/foundation/scene/Disclosure";
import { BuiltinPolicySheet } from "./BuiltinPolicySheet";
import { CalloutSheet } from "./CalloutSheet";

type Editor =
  | "picker"
  | "custom"
  | { stage: Stage; index: number; initial?: ExternalCallout }
  | { builtin: BuiltinItem["builtin"]; initial?: BuiltinItem };

function PolicyPicker({
  chain,
  custom,
  select,
  onClose,
}: {
  chain: PolicyChain;
  custom: boolean;
  select: (editor: Editor) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { full, available } = availability(chain);
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>
            {t(custom ? "gateway_policies.addCallout" : "gateway_policies.add")}
          </SheetTitle>
          <SheetDescription>
            {t(
              custom
                ? "gateway_policies.chooseStage"
                : "gateway_policies.chooseType",
            )}
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-3 py-4">
          {custom
            ? stages.map((stage) => (
                <Button
                  key={stage}
                  variant="outline"
                  className="w-full justify-between"
                  disabled={full.includes(stage)}
                  onClick={() => select({ stage, index: chain[stage].length })}
                >
                  {t(`gateway_policies.stages.${stage}`)}{" "}
                  <span>
                    {chain[stage].length} / {stageCapacity}
                  </span>
                </Button>
              ))
            : (
                [
                  "header_modifier",
                  "system_prompt",
                  "content_guardrail",
                  "custom",
                ] as const
              ).map((kind) => {
                const disabled =
                  kind === "custom"
                    ? full.length === stages.length
                    : kind === "content_guardrail"
                      ? !available.length
                      : full.includes("request");
                return (
                  <Button
                    key={kind}
                    variant="outline"
                    className="h-auto w-full flex-col items-start whitespace-normal p-4 text-left"
                    disabled={disabled}
                    onClick={() =>
                      select(kind === "custom" ? "custom" : { builtin: kind })
                    }
                  >
                    {t(`gateway_policies.types.${kind}`)}
                    <span className="font-normal text-muted-foreground">
                      {t(`gateway_policies.descriptions.${kind}`)}
                    </span>
                    {disabled && (
                      <span>{t("gateway_policies.unavailable")}</span>
                    )}
                  </Button>
                );
              })}
        </div>
        {custom ? (
          <Button variant="outline" onClick={() => select("picker")}>
            {t("gateway_policies.back")}
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">
            {stages
              .map(
                (stage) =>
                  t(`gateway_policies.stages.${stage}`) +
                  " " +
                  chain[stage].length +
                  "/" +
                  stageCapacity,
              )
              .join(" · ")}
          </p>
        )}
      </SheetContent>
    </Sheet>
  );
}

type Props = {
  scope: PolicyScope;
  chain: PolicyChain;
  editable: boolean;
  title: string;
};

export function PolicyChainEditor({ scope, chain, editable, title }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<PolicyChain | null>(null);
  const [sheet, setSheet] = useState<Editor | null>(null);
  const { save, reset, error, isLoading } = useSavePolicies(scope);
  const editing = editable && draft !== null;
  const current = editing ? draft : chain;
  const apply = (next: PolicyChain) => {
    setDraft(next);
    setSheet(null);
  };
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
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={isLoading}
                onClick={() => setSheet("picker")}
              >
                <Plus />
                {t("gateway_policies.add")}
              </Button>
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
          {policyError(error, t)}
        </p>
      )}
      {stages.map((stage) => {
        const items = current[stage];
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
            >
              {!items.length && (
                <p className="text-sm text-muted-foreground">
                  {t("gateway_policies.empty")}
                </p>
              )}
              <ol className="divide-y">
                {items.map((item, index) => {
                  const { positions, linked, failMode } = policyRow(
                    current,
                    stage,
                    item,
                  );
                  const view = item.builtin ? null : calloutView(stage, item);
                  const edit = () =>
                    setSheet(
                      item.builtin
                        ? { builtin: item.builtin, initial: item }
                        : { stage, index, initial: item },
                    );
                  return (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1 space-y-1 text-sm">
                        {linked ? (
                          <Button
                            variant="link"
                            className="h-auto whitespace-normal p-0 text-left"
                            disabled={!editing || isLoading}
                            onClick={edit}
                          >
                            {t("gateway_policies.linked", {
                              position: index + 1,
                              id: item.id,
                            })}
                          </Button>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="break-all">
                                {index + 1}. {item.id}
                              </strong>
                              <Badge variant="secondary">
                                {t(`gateway_policies.options.${failMode}`)}
                              </Badge>
                            </div>
                            <p>{policySummary(item, t)}</p>
                            {positions.length > 1 && (
                              <p className="text-xs text-muted-foreground">
                                {positions
                                  .map((pos) =>
                                    t("gateway_policies.position", {
                                      stage: t(
                                        `gateway_policies.stages.${pos.stage}`,
                                      ),
                                      position: pos.index + 1,
                                    }),
                                  )
                                  .join(" · ")}
                              </p>
                            )}
                            {view && (
                              <p className="break-all text-xs text-muted-foreground">
                                {view.serviceUrl} ·{" "}
                                {t(`gateway_policies.options.${view.input}`)} ·{" "}
                                {t("gateway_policies.timeout", {
                                  ms: view.timeout,
                                })}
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
                            )}
                          </>
                        )}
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
                            onClick={() =>
                              setDraft(
                                movePolicy(current, stage, index, index - 1),
                              )
                            }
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
                            onClick={() =>
                              setDraft(
                                movePolicy(current, stage, index, index + 1),
                              )
                            }
                          >
                            <ArrowDown />
                          </Button>
                          {!linked && (
                            <>
                              {" "}
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={isLoading}
                                onClick={edit}
                              >
                                {t("buttons.edit")}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive"
                                disabled={isLoading}
                                onClick={() =>
                                  setDraft(removePolicy(current, stage, index))
                                }
                              >
                                {t("gateway_policies.remove")}
                              </Button>
                            </>
                          )}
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
      {sheet &&
        editing &&
        (typeof sheet === "string" ? (
          <PolicyPicker
            chain={current}
            custom={sheet === "custom"}
            select={setSheet}
            onClose={() => setSheet(null)}
          />
        ) : "builtin" in sheet ? (
          <BuiltinPolicySheet
            {...sheet}
            chain={current}
            onClose={() => setSheet(null)}
            onApply={apply}
          />
        ) : (
          <CalloutSheet
            stage={sheet.stage}
            initial={sheet.initial}
            otherIds={current[sheet.stage]
              .filter((_, i) => i !== sheet.index)
              .map((i) => i.id)}
            onClose={() => setSheet(null)}
            onApply={(item) => {
              const next = current[sheet.stage].slice();
              next[sheet.index] = item;
              apply({ ...current, [sheet.stage]: next });
            }}
          />
        ))}
    </section>
  );
}
