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
import {
  availability,
  capacityHints,
  movePolicy,
  policyCards,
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
import { SegmentedControl } from "@/foundation/type/SegmentedControl";
import { BuiltinPolicySheet } from "./BuiltinPolicySheet";
import { CalloutSheet } from "./CalloutSheet";

type Editor =
  | "picker"
  | "custom"
  | { stage: Stage; index: number; initial?: ExternalCallout }
  | { builtin: BuiltinItem["builtin"]; initial?: BuiltinItem };

type ViewMode = "list" | "pipeline";

const builtinKinds = [
  "content_guardrail",
  "system_prompt",
  "header_modifier",
] as const;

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
                  className="h-auto w-full items-start justify-between whitespace-normal p-3 text-left"
                  disabled={full.includes(stage)}
                  onClick={() => select({ stage, index: chain[stage].length })}
                >
                  <span className="space-y-0.5">
                    <span className="block">
                      {t(`gateway_policies.stages.${stage}`)}
                    </span>
                    <span className="block text-xs font-normal text-muted-foreground">
                      {t(`gateway_policies.hints.${stage}`)}
                    </span>
                  </span>
                  {chain[stage].length >= stageCapacity - 1 && (
                    <span className="ml-2 shrink-0 text-xs text-muted-foreground tabular-nums">
                      {chain[stage].length} / {stageCapacity}
                    </span>
                  )}
                </Button>
              ))
            : [...builtinKinds, "custom" as const].map((kind) => {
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
                    {kind !== "custom" &&
                      capacityHints(chain, kind).map(({ stage, count }) => (
                        <span
                          key={stage}
                          className="text-xs text-muted-foreground"
                        >
                          {t("gateway_policies.capacityHint", {
                            stage: t(`gateway_policies.stages.${stage}`),
                            count,
                            capacity: stageCapacity,
                          })}
                        </span>
                      ))}
                    {disabled && (
                      <span className="text-xs text-muted-foreground">
                        {t("gateway_policies.unavailable")}
                      </span>
                    )}
                  </Button>
                );
              })}
        </div>
        {custom && (
          <Button variant="outline" onClick={() => select("picker")}>
            {t("gateway_policies.back")}
          </Button>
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
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [orderDraft, setOrderDraft] = useState<PolicyChain | null>(null);
  const [sheet, setSheet] = useState<Editor | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [confirmViewChange, setConfirmViewChange] = useState(false);
  const { save, reset, error, isLoading } = useSavePolicies(scope);

  const reordering = editable && orderDraft !== null;
  const current = reordering ? orderDraft : chain;
  const cards = policyCards(current);
  const errorText = error ? policyError(error, t) : undefined;

  const commit = (next: PolicyChain, onDone?: () => void) => {
    reset();
    save(next, () => {
      setOrderDraft(null);
      setConfirmRemove(null);
      onDone?.();
    });
  };

  const openEditor = (next: Editor) => {
    reset();
    setConfirmRemove(null);
    setSheet(next);
  };

  const closeSheet = () => {
    reset();
    setSheet(null);
  };

  const renderRemoveAction = (
    key: string,
    stage: Stage,
    index: number,
    disabled: boolean,
  ) =>
    confirmRemove === key ? (
      <div className="flex items-center gap-1">
        <Button
          variant="destructive"
          size="sm"
          disabled={disabled}
          onClick={() => commit(removePolicy(current, stage, index))}
        >
          {t("gateway_policies.confirmRemove")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() => setConfirmRemove(null)}
        >
          {t("buttons.cancel")}
        </Button>
      </div>
    ) : (
      <Button
        variant="ghost"
        size="sm"
        className="text-destructive"
        disabled={disabled}
        onClick={() => setConfirmRemove(key)}
      >
        {t("gateway_policies.remove")}
      </Button>
    );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            ariaLabel={t("gateway_policies.viewLabel")}
            value={viewMode}
            items={[
              { value: "list", label: t("gateway_policies.views.list") },
              {
                value: "pipeline",
                label: t("gateway_policies.views.pipeline"),
              },
            ]}
            onValueChange={(next) => {
              if (next === "list" && orderDraft) {
                setConfirmViewChange(true);
                return;
              }
              setViewMode(next);
              if (next === "list") {
                setOrderDraft(null);
                reset();
              }
            }}
          />
          {editable &&
            (reordering ? (
              <>
                <Button
                  variant="outline"
                  disabled={isLoading}
                  onClick={() => {
                    setOrderDraft(null);
                    reset();
                  }}
                >
                  {t("buttons.cancel")}
                </Button>
                <Button disabled={isLoading} onClick={() => commit(orderDraft)}>
                  {t("gateway_policies.saveOrder")}
                </Button>
              </>
            ) : (
              <Button disabled={isLoading} onClick={() => openEditor("picker")}>
                <Plus />
                {t("gateway_policies.add")}
              </Button>
            ))}
        </div>
      </div>

      {confirmViewChange && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <span>{t("gateway_policies.discardOrderPrompt")}</span>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirmViewChange(false)}
            >
              {t("buttons.cancel")}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setOrderDraft(null);
                setConfirmViewChange(false);
                setViewMode("list");
                reset();
              }}
            >
              {t("gateway_policies.discardChanges")}
            </Button>
          </div>
        </div>
      )}

      {errorText && !sheet && (
        <p role="alert" className="text-sm text-destructive">
          {errorText}
        </p>
      )}

      {viewMode === "list" ? (
        cards.length === 0 ? (
          editable ? (
            <div className="space-y-4 rounded-md border bg-muted/20 p-5">
              <div className="space-y-1">
                <h3 className="text-sm font-medium">
                  {t("gateway_policies.emptyGuideTitle")}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {t("gateway_policies.emptyGuideSubtitle")}
                </p>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                {builtinKinds.map((kind) => (
                  <Button
                    key={kind}
                    variant="outline"
                    className="h-auto flex-col items-start justify-start gap-1.5 whitespace-normal bg-background p-4 text-left"
                    disabled={isLoading}
                    onClick={() => openEditor({ builtin: kind })}
                  >
                    <span className="font-medium">
                      {t(`gateway_policies.types.${kind}`)}
                    </span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {t(`gateway_policies.descriptions.${kind}`)}
                    </span>
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
                <span>{t("gateway_policies.emptyCustomPrompt")}</span>
                <Button
                  variant="link"
                  className="h-auto p-0"
                  disabled={isLoading}
                  onClick={() => openEditor("custom")}
                >
                  + {t("gateway_policies.addCallout")}
                </Button>
              </div>
            </div>
          ) : (
            <p className="rounded-md border p-4 text-sm text-muted-foreground">
              {t("gateway_policies.empty")}
            </p>
          )
        ) : (
          <ul className="space-y-3">
            {cards.map((card) => {
              const {
                key,
                item,
                stage,
                index,
                direction,
                isBuiltin,
                typeKey,
                hasAuditHint,
                failMode,
                view,
              } = card;
              const timingLabel = direction
                ? t(`gateway_policies.options.${direction}`)
                : t(`gateway_policies.stages.${stage}`);
              return (
                <li
                  key={key}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-md border p-4"
                >
                  <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={isBuiltin ? "default" : "outline"}>
                        {t(`gateway_policies.types.${typeKey}`)}
                      </Badge>
                      <strong className="break-all">{item.id}</strong>
                      <Badge variant="secondary">{timingLabel}</Badge>
                      <Badge variant="outline">
                        {t(`gateway_policies.options.${failMode}`)}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {policySummary(item, t)}
                    </p>
                    {hasAuditHint && (
                      <p className="text-xs text-muted-foreground">
                        {t("gateway_policies.auditHint")}
                      </p>
                    )}
                    {view && (
                      <p className="break-all text-xs text-muted-foreground">
                        {view.serviceUrl} ·{" "}
                        {t(`gateway_policies.options.${view.input}`)} ·{" "}
                        {t("gateway_policies.timeout", { ms: view.timeout })}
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
                                .map((k) => t(`gateway_policies.options.${k}`))
                                .join(", "),
                            })}
                      </p>
                    )}
                  </div>
                  {editable && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isLoading}
                        onClick={() => openEditor(card.editor)}
                      >
                        {t("buttons.edit")}
                      </Button>
                      {renderRemoveAction(key, stage, index, isLoading)}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )
      ) : (
        <div className="space-y-3">
          {stages.map((stage) => {
            const items = current[stage];
            const showQuota = items.length >= stageCapacity - 1;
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
                      {t(`gateway_policies.stages.${stage}`)}
                      {showQuota && (
                        <span className="ml-2 text-muted-foreground tabular-nums">
                          {items.length} / {stageCapacity}
                        </span>
                      )}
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
                      const { positions, linked, failMode, view, editor } =
                        policyRow(current, stage, index);
                      const rowKey = `${stage}:${item.id}`;
                      const edit = () => openEditor(editor);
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
                                disabled={!editable || isLoading || reordering}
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
                                    {t(
                                      `gateway_policies.options.${view.input}`,
                                    )}{" "}
                                    ·{" "}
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
                                            .map((k) =>
                                              t(
                                                `gateway_policies.options.${k}`,
                                              ),
                                            )
                                            .join(", "),
                                        })}
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                          {editable && (
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={isLoading || !index}
                                aria-label={t("gateway_policies.up", {
                                  id: item.id,
                                })}
                                onClick={() =>
                                  setOrderDraft(
                                    movePolicy(
                                      current,
                                      stage,
                                      index,
                                      index - 1,
                                    ),
                                  )
                                }
                              >
                                <ArrowUp />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={
                                  isLoading || index === items.length - 1
                                }
                                aria-label={t("gateway_policies.down", {
                                  id: item.id,
                                })}
                                onClick={() =>
                                  setOrderDraft(
                                    movePolicy(
                                      current,
                                      stage,
                                      index,
                                      index + 1,
                                    ),
                                  )
                                }
                              >
                                <ArrowDown />
                              </Button>
                              {!linked && !reordering && (
                                <>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={isLoading}
                                    onClick={edit}
                                  >
                                    {t("buttons.edit")}
                                  </Button>
                                  {renderRemoveAction(
                                    rowKey,
                                    stage,
                                    index,
                                    isLoading,
                                  )}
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
        </div>
      )}

      {sheet &&
        editable &&
        (typeof sheet === "string" ? (
          <PolicyPicker
            chain={current}
            custom={sheet === "custom"}
            select={setSheet}
            onClose={closeSheet}
          />
        ) : "builtin" in sheet ? (
          <BuiltinPolicySheet
            {...sheet}
            chain={current}
            saving={isLoading}
            saveError={errorText}
            onClose={closeSheet}
            onApply={(next) => commit(next, () => setSheet(null))}
          />
        ) : (
          <CalloutSheet
            stage={sheet.stage}
            initial={sheet.initial}
            otherIds={current[sheet.stage]
              .filter((_, i) => i !== sheet.index)
              .map((i) => i.id)}
            saving={isLoading}
            saveError={errorText}
            onClose={closeSheet}
            onApply={(item) => {
              const next = current[sheet.stage].slice();
              next[sheet.index] = item;
              commit({ ...current, [sheet.stage]: next }, () => setSheet(null));
            }}
          />
        ))}
    </section>
  );
}
