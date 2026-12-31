import { ArrowDown, ArrowUp, Link2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  type executionFlow,
  insertionSlot,
  type Lane,
  type Slot,
} from "@/domains/gateway-policy/lib/chain";
import { policySummary } from "@/domains/gateway-policy/lib/policies";
import type { Stage } from "@/domains/gateway-policy/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";

type Flow = ReturnType<typeof executionFlow>;
type Section = Flow["inputs"][number];
type Node = Section["nodes"][number];
type Props = {
  flow: Flow;
  editable: boolean;
  ordering: boolean;
  saving: boolean;
  onMove: (lane: Lane, index: number, to: number) => void;
  onEdit: (editor: Node["editor"]) => void;
  onInsert: (slot: Slot) => void;
  onRemove: (stage: Stage, index: number) => void;
};

export function PolicyFlow({
  flow,
  editable,
  ordering,
  saving,
  onMove,
  onEdit,
  onInsert,
  onRemove,
}: Props) {
  const { t } = useTranslation();
  const [highlight, setHighlight] = useState<string>();
  const [removing, setRemoving] = useState<string>();
  const locked = ordering || saving;

  const renderSection = (
    { lane, nodes, localCount }: Section,
    connectedTop = false,
  ) => {
    const title =
      lane === "output"
        ? t("gateway_policies.combinedOutput")
        : t(`gateway_policies.stages.${lane}`);
    const insert = (index: number) => {
      if (!editable || locked) return null;
      const label = t("gateway_policies.insertAt", { stage: title });
      return (
        <button
          type="button"
          aria-label={label}
          title={label}
          className="relative -ml-3 flex size-6 items-center justify-center rounded-full border bg-background text-muted-foreground hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => {
            setRemoving(undefined);
            onInsert(insertionSlot(lane, index));
          }}
        >
          <Plus className="size-3.5" />
        </button>
      );
    };
    return (
      <section key={lane} className="min-w-0">
        {!connectedTop && <h3 className="mb-2 text-sm font-medium">{title}</h3>}
        <div
          className={cn(
            "ml-3 border-l-2 border-border pb-1",
            connectedTop && "pt-1",
          )}
        >
          {connectedTop && (
            <h3 className="pb-2 pl-5 text-sm font-medium">{title}</h3>
          )}
          {nodes.map((node) => {
            const { identity, item, view, index, stage } = node;
            const local = editable && node.local;
            const summary = policySummary(item, t, { includeType: false });
            const key = `${stage}:${identity}`;
            const editing = local && !locked;
            const linked = node.linked ? identity : undefined;
            return (
              <div key={identity}>
                {node.local && insert(index)}
                <div className="relative py-1 pl-5">
                  <span
                    aria-hidden
                    className={cn(
                      "absolute -left-[7px] top-1/2 size-3 -translate-y-1/2 rounded-full ring-2 ring-background",
                      node.local
                        ? "bg-primary"
                        : "border-2 border-border bg-background",
                    )}
                  />
                  <div
                    className={cn(
                      "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border px-3 py-2.5 text-sm transition-colors",
                      node.local ? "bg-background" : "bg-muted/30",
                      linked &&
                        highlight === linked &&
                        "border-primary bg-primary/5",
                      editing && "hover:border-primary/60",
                    )}
                    onMouseEnter={() => setHighlight(linked)}
                    onMouseLeave={() => setHighlight(undefined)}
                    onFocus={() => setHighlight(linked)}
                    onBlur={() => setHighlight(undefined)}
                  >
                    <button
                      type="button"
                      disabled={!editing}
                      onClick={() => {
                        setRemoving(undefined);
                        onEdit(node.editor);
                      }}
                      className="min-w-0 flex-1 basis-60 space-y-1 rounded text-left focus-visible:ring-2 focus-visible:ring-ring enabled:cursor-pointer"
                    >
                      <span className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline">
                          {t(`gateway_policies.scope.${node.source}`)}
                        </Badge>
                        <span className="font-medium text-muted-foreground">
                          {t(`gateway_policies.types.${node.typeKey}`)}
                        </span>
                        <strong className="break-all">{item.id}</strong>
                        {linked && (
                          <span
                            className="inline-flex items-center gap-1 text-xs text-primary"
                            title={t("gateway_policies.linked")}
                          >
                            <Link2 className="size-3.5" />
                            {t(`gateway_policies.options.${node.direction}`)}
                          </span>
                        )}
                      </span>
                      <span className="block break-words text-xs text-muted-foreground">
                        {summary || view?.serviceUrl} ·{" "}
                        {t(`gateway_policies.options.${node.failMode}`)}
                      </span>
                      {view && (
                        <span className="block break-words text-xs text-muted-foreground">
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
                                  .map((k) =>
                                    t(`gateway_policies.options.${k}`),
                                  )
                                  .join(", "),
                              })}
                        </span>
                      )}
                    </button>
                    {local && (
                      <div className="ml-auto flex items-center">
                        {localCount > 1 &&
                          ([-1, 1] as const).map((delta) => (
                            <Button
                              key={delta}
                              variant="ghost"
                              size="icon"
                              className="size-8"
                              disabled={
                                saving ||
                                index + delta < 0 ||
                                index + delta >= localCount
                              }
                              aria-label={t(
                                delta < 0
                                  ? "gateway_policies.up"
                                  : "gateway_policies.down",
                                { id: item.id },
                              )}
                              onClick={() => {
                                setRemoving(undefined);
                                onMove(lane, index, index + delta);
                              }}
                            >
                              {delta < 0 ? <ArrowUp /> : <ArrowDown />}
                            </Button>
                          ))}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          disabled={locked}
                          aria-label={t("buttons.edit")}
                          onClick={() => {
                            setRemoving(undefined);
                            onEdit(node.editor);
                          }}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 hover:text-destructive"
                          disabled={locked}
                          aria-label={t("gateway_policies.remove")}
                          onClick={() => setRemoving(key)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    )}
                    {local && removing === key && (
                      <div className="flex w-full flex-wrap items-center justify-end gap-2 border-t pt-2">
                        {linked && (
                          <span className="mr-auto text-xs text-destructive">
                            {t("gateway_policies.removeLinked", {
                              id: item.id,
                            })}
                          </span>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={locked}
                          onClick={() => setRemoving(undefined)}
                        >
                          {t("buttons.cancel")}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={locked}
                          onClick={() => {
                            setRemoving(undefined);
                            onRemove(stage, index);
                          }}
                        >
                          {t("gateway_policies.confirmRemove")}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {nodes.length ? (
            insert(localCount)
          ) : (
            <div className="relative py-1 pl-5">
              <span
                aria-hidden
                className="absolute -left-[7px] top-1/2 size-3 -translate-y-1/2 rounded-full border-2 border-border bg-background"
              />
              {editable ? (
                <button
                  type="button"
                  disabled={locked}
                  aria-label={t("gateway_policies.insertAt", { stage: title })}
                  onClick={() => onInsert(insertionSlot(lane, 0))}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border bg-background px-3 py-3 text-xs text-muted-foreground hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Plus className="size-3.5" />
                  {t("gateway_policies.add")}
                </button>
              ) : (
                <div className="rounded-lg border border-dashed border-border px-3 py-3 text-center text-xs text-muted-foreground">
                  {t("gateway_policies.empty")}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    );
  };
  const fork = flow.outputs.length === 2;
  const hasInputs = flow.inputs.length > 0;
  return (
    <div className="space-y-0">
      {flow.inputs.map((section, i) => renderSection(section, i > 0))}
      {!!flow.outputs.length && (
        <>
          {hasInputs ? (
            fork ? (
              <div className="relative grid gap-5 md:grid-cols-2">
                <div className="relative ml-3 border-l-2 border-border py-3 pl-5">
                  <span
                    aria-hidden
                    className="absolute -left-[7px] top-1/2 z-10 size-3 -translate-y-1/2 rounded-full border-2 border-primary bg-background ring-2 ring-background"
                  />
                  <span
                    aria-hidden
                    className="pointer-events-none absolute left-0 -right-[33px] top-1/2 z-0 hidden -translate-y-1/2 border-t-2 border-border md:block"
                  />
                  <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-foreground">
                      {t("gateway_policies.inference")}
                    </span>
                  </div>
                </div>
                <div className="relative hidden md:flex md:items-center md:justify-end">
                  <div
                    aria-hidden
                    className="pointer-events-none absolute left-3 top-1/2 bottom-0 border-l-2 border-border"
                  >
                    <span className="absolute -left-[5px] -top-[5px] size-2 rounded-full bg-border" />
                  </div>
                </div>
              </div>
            ) : (
              <div className="relative ml-3 border-l-2 border-border py-3 pl-5">
                <span
                  aria-hidden
                  className="absolute -left-[7px] top-1/2 size-3 -translate-y-1/2 rounded-full border-2 border-primary bg-background ring-2 ring-background"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-foreground">
                    {t("gateway_policies.inference")}
                  </span>
                </div>
              </div>
            )
          ) : null}
          {fork ? (
            <div className="grid gap-x-5 gap-y-2 md:grid-cols-2">
              {flow.outputs.map((section) => renderSection(section, hasInputs))}
            </div>
          ) : (
            flow.outputs.map((section) => renderSection(section, hasInputs))
          )}
        </>
      )}
    </div>
  );
}
