import { Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useSavePolicies } from "@/domains/gateway-policy/hooks/use-gateway-policies";
import {
  executionFlow,
  insertPolicy,
  movePolicy,
  type ParentChain,
  removePolicy,
  type Slot,
  sameOrder,
} from "@/domains/gateway-policy/lib/chain";
import { policyError } from "@/domains/gateway-policy/lib/policies";
import type {
  BuiltinItem,
  ExternalCallout,
  PolicyChain,
  PolicyScope,
  Stage,
} from "@/domains/gateway-policy/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { BuiltinPolicySheet } from "./BuiltinPolicySheet";
import { CalloutSheet } from "./CalloutSheet";
import { PolicyFlow } from "./PolicyFlow";
import { PolicySheetHeader } from "./PolicySheetHeader";

type Editor =
  | { picker: true }
  | { stage: Stage; index?: number; initial?: ExternalCallout }
  | { builtin: BuiltinItem["builtin"]; initial?: BuiltinItem };

const builtinKinds = [
  "content_guardrail",
  "system_prompt",
  "header_modifier",
] as const;

function PolicyChoices({
  select,
  inline = false,
  slot,
}: {
  select: (editor: Editor) => void;
  inline?: boolean;
  slot?: Slot;
}) {
  const { t } = useTranslation();
  return (
    <>
      <h3 className="text-sm font-medium">{t("gateway_policies.builtins")}</h3>
      <div className={inline ? "grid gap-3 md:grid-cols-3" : "grid gap-3"}>
        {builtinKinds
          .filter(
            (kind) =>
              !slot || slot.lane === "request" || kind === "content_guardrail",
          )
          .map((kind) => (
            <Button
              key={kind}
              variant="outline"
              className="h-auto flex-col items-start justify-start gap-1 whitespace-normal p-3 text-left"
              onClick={() => select({ builtin: kind })}
            >
              <span>{t(`gateway_policies.types.${kind}`)}</span>
              <span className="text-xs font-normal text-muted-foreground">
                {t(`gateway_policies.descriptions.${kind}`)}
              </span>
            </Button>
          ))}
      </div>
      <h3 className="border-t pt-3 text-sm font-medium">
        {t("gateway_policies.extensions")}
      </h3>
      {(slot?.lane === "output"
        ? (["response", "response_stream"] as const)
        : [slot?.lane ?? ("request" as const)]
      ).map((stage) => (
        <Button
          key={stage}
          variant="outline"
          className="h-auto w-full flex-col items-start gap-1 whitespace-normal p-3 text-left"
          onClick={() => select({ stage })}
        >
          <span>
            {t("gateway_policies.types.custom")}
            {slot?.lane === "output" &&
              ` · ${t(`gateway_policies.stages.${stage}`)}`}
          </span>
          <span className="text-xs font-normal text-muted-foreground">
            {t("gateway_policies.descriptions.custom")}
          </span>
        </Button>
      ))}
    </>
  );
}

type Props = {
  scope: PolicyScope;
  parents?: ParentChain[];
  chain: PolicyChain;
  editable: boolean;
  title: ReactNode;
  onOrdering?: (active: boolean) => void;
  onAdd?: () => void;
};

export function PolicyChainEditor({
  scope,
  parents,
  chain,
  editable,
  title,
  onOrdering,
  onAdd,
}: Props) {
  const { t } = useTranslation();
  const [slot, setSlot] = useState<Slot>();
  const [orderDraft, setDraft] = useState<PolicyChain | null>(null);
  const setOrderDraft = (draft: PolicyChain | null) => {
    setDraft(draft);
    onOrdering?.(draft !== null);
  };
  const [sheet, setSheet] = useState<Editor | null>(null);
  const { save, reset, error, isLoading } = useSavePolicies();

  const reordering = editable && orderDraft !== null;
  const current = reordering ? orderDraft : chain;
  const flow = executionFlow(current, scope, parents);
  const errorText = error ? policyError(error, t) : undefined;

  const commit = (next: PolicyChain, onDone?: () => void) => {
    reset();
    save(scope, next, () => {
      setOrderDraft(null);

      onDone?.();
    });
  };

  const openEditor = (next: Editor, at?: Slot) => {
    reset();
    setSlot(at);
    setSheet(next);
  };

  const closeSheet = () => {
    reset();
    setSheet(null);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {typeof title === "string" ? (
          <h2 className="font-semibold">{title}</h2>
        ) : (
          title
        )}
        {editable && !reordering && (
          <Button
            disabled={isLoading}
            onClick={() => (onAdd ? onAdd() : openEditor({ picker: true }))}
          >
            <Plus />
            {t("gateway_policies.add")}
          </Button>
        )}
      </div>
      {reordering && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-md border bg-background p-2 text-sm">
          <span className="mr-auto">{t("gateway_policies.orderDraft")}</span>
          <Button
            variant="outline"
            disabled={isLoading}
            onClick={() => {
              reset();
              setOrderDraft(null);
            }}
          >
            {t("buttons.cancel")}
          </Button>
          <Button disabled={isLoading} onClick={() => commit(orderDraft)}>
            {t("gateway_policies.saveOrder")}
          </Button>
        </div>
      )}
      {errorText && !sheet && (
        <p role="alert" className="text-sm text-destructive">
          {errorText}
        </p>
      )}
      <PolicyFlow
        flow={flow}
        editable={editable}
        ordering={reordering}
        saving={isLoading}
        onMove={(lane, index, to) => {
          reset();
          const next = movePolicy(current, lane, index, to);
          setOrderDraft(sameOrder(next, chain) ? null : next);
        }}
        onEdit={openEditor}
        onInsert={(at) =>
          openEditor(
            at.lane === "ingress" ? { stage: "ingress" } : { picker: true },
            at,
          )
        }
        onRemove={(stage, index) => commit(removePolicy(current, stage, index))}
      />
      {!flow.inputs.length &&
        !flow.outputs.length &&
        (editable ? (
          <div className="space-y-4 rounded-md border bg-muted/20 p-5">
            <div className="space-y-1">
              <h3 className="text-sm font-medium">
                {t("gateway_policies.emptyGuideTitle")}
              </h3>
              <p className="text-sm text-muted-foreground">
                {t("gateway_policies.emptyGuideSubtitle")}
              </p>
            </div>
            <PolicyChoices inline select={openEditor} />
          </div>
        ) : (
          <p className="rounded-md border p-4 text-sm text-muted-foreground">
            {t("gateway_policies.empty")}
          </p>
        ))}
      {sheet &&
        editable &&
        ("picker" in sheet ? (
          <Sheet
            open
            onOpenChange={(open) => {
              if (!open) closeSheet();
            }}
          >
            <SheetContent className="space-y-3 overflow-y-auto sm:max-w-xl">
              <PolicySheetHeader
                scope={scope}
                title={t("gateway_policies.add")}
                description={t("gateway_policies.chooseType")}
              />
              <PolicyChoices slot={slot} select={setSheet} />
            </SheetContent>
          </Sheet>
        ) : "builtin" in sheet ? (
          <BuiltinPolicySheet
            scope={scope}
            {...sheet}
            slot={slot}
            chain={current}
            saving={isLoading}
            saveError={errorText}
            onClose={closeSheet}
            onApply={(next) => commit(next, () => setSheet(null))}
          />
        ) : (
          <CalloutSheet
            scope={scope}
            stage={sheet.stage}
            start={slot?.positions}
            onStageChange={(stage) => {
              reset();
              setSheet({ stage });
            }}
            initial={sheet.initial}
            index={sheet.index}
            otherIds={current[sheet.stage]
              .filter((_, i) => i !== sheet.index)
              .map((i) => i.id)}
            saving={isLoading}
            saveError={errorText}
            onClose={closeSheet}
            onApply={(item, position) => {
              const next = insertPolicy(
                current[sheet.stage],
                item,
                sheet.index,
                position,
              );
              commit({ ...current, [sheet.stage]: next }, () => setSheet(null));
            }}
          />
        ))}
    </section>
  );
}
