import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useSavePolicies } from "@/domains/gateway-policy/hooks/use-gateway-policies";
import { emptyChain, insertPolicy } from "@/domains/gateway-policy/lib/chain";
import {
  configuredRouteTargets,
  creationScope,
  findChain,
  type PolicyCreationTarget,
  type PolicyTargetMode,
  policyError,
} from "@/domains/gateway-policy/lib/policies";
import type {
  GatewayPolicy,
  PolicyChain,
  PolicyScope,
  Stage,
} from "@/domains/gateway-policy/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import { BuiltinPolicySheet } from "./BuiltinPolicySheet";
import { CalloutSheet } from "./CalloutSheet";
import { TargetPicker } from "./TargetPicker";

type Editor =
  | { builtin: "content_guardrail" | "system_prompt" | "header_modifier" }
  | { stage: Stage };
type Props = {
  workspace: string;
  rows: GatewayPolicy[];
  onClose: () => void;
  onSaved: (scope: PolicyScope) => void;
};

const builtinKinds = [
  "content_guardrail",
  "system_prompt",
  "header_modifier",
] as const;

export function PolicyCreationSheet({
  workspace,
  rows,
  onClose,
  onSaved,
}: Props) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<PolicyTargetMode>();
  const [target, setTarget] = useState<PolicyCreationTarget>();
  const [editor, setEditor] = useState<Editor>();
  const scope = creationScope(workspace, mode, target);

  const group = useId();
  const { save, reset, error, isLoading } = useSavePolicies();
  const scopeFields = (
    <fieldset className="min-w-0 space-y-2" disabled={isLoading}>
      <legend className="text-sm font-medium">
        {t("gateway_policies.applyTo")}
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["workspace", "route"] as const).map((value) => (
          <label
            key={value}
            htmlFor={group + value}
            className={cn(
              "flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium focus-within:ring-2 focus-within:ring-ring",
              mode === value
                ? "border-primary bg-primary/10 text-primary"
                : "border-input bg-background hover:border-primary",
              !isLoading && "cursor-pointer",
            )}
          >
            <input
              id={group + value}
              type="radio"
              name={group}
              value={value}
              checked={mode === value}
              onChange={() => {
                reset();
                setMode(value);
                setTarget(undefined);
              }}
              className="size-4 shrink-0 cursor-inherit accent-primary"
            />
            {t(
              value === "workspace"
                ? "gateway_policies.currentWorkspace"
                : "gateway_policies.specificEndpoint",
            )}
          </label>
        ))}
      </div>
      {mode === "route" && (
        <TargetPicker
          workspace={workspace}
          target={target}
          counts={configuredRouteTargets(rows, workspace).counts}
          disabled={isLoading}
          onSelect={(kind, name) => {
            reset();
            setTarget({ kind, name });
          }}
        />
      )}
    </fieldset>
  );

  if (editor) {
    const chain = scope ? findChain(rows, scope) : emptyChain();
    const commit = (next: PolicyChain) => {
      if (scope) save(scope, next, () => onSaved(scope));
    };
    const form = {
      scope,
      scopeFields,
      saving: isLoading,
      saveError: error ? policyError(error, t) : undefined,
      onClose,
      onBack: () => {
        reset();
        setEditor(undefined);
      },
    };
    if ("builtin" in editor) {
      return (
        <BuiltinPolicySheet
          {...form}
          builtin={editor.builtin}
          chain={chain}
          onApply={commit}
        />
      );
    }
    const { stage } = editor;
    return (
      <CalloutSheet
        {...form}
        stage={stage}
        otherIds={chain[stage].map((item) => item.id)}
        onStageChange={(stage) => setEditor({ stage })}
        onApply={(item, position) =>
          commit({
            ...chain,
            [stage]: insertPolicy(chain[stage], item, undefined, position),
          })
        }
      />
    );
  }

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="space-y-4 overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{t("gateway_policies.add")}</SheetTitle>
          <SheetDescription>
            {t("gateway_policies.chooseType")}
          </SheetDescription>
        </SheetHeader>
        {scopeFields}
        <div className="space-y-3">
          <h3 className="text-sm font-medium">
            {t("gateway_policies.builtins")}
          </h3>
          <div className="grid gap-3">
            {builtinKinds.map((builtin) => (
              <Button
                key={builtin}
                variant="outline"
                disabled={!scope}
                className="h-auto flex-col items-start justify-start gap-1 whitespace-normal p-3 text-left"
                onClick={() => setEditor({ builtin })}
              >
                <span>{t(`gateway_policies.types.${builtin}`)}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {t(`gateway_policies.descriptions.${builtin}`)}
                </span>
              </Button>
            ))}
          </div>
          <h3 className="border-t pt-3 text-sm font-medium">
            {t("gateway_policies.extensions")}
          </h3>
          <Button
            variant="outline"
            disabled={!scope}
            className="h-auto w-full flex-col items-start gap-1 whitespace-normal p-3 text-left"
            onClick={() => setEditor({ stage: "request" })}
          >
            <span>{t("gateway_policies.types.custom")}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {t("gateway_policies.descriptions.custom")}
            </span>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
