import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetFooter } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { usePolicyPositions } from "@/domains/gateway-policy/hooks/use-policy-positions";
import {
  blocks,
  calloutErrors,
  calloutView,
  credentialView,
  defaults,
  limits,
  listLimits,
  parseParams,
  stageCallout,
  streamFields,
} from "@/domains/gateway-policy/lib/callout";
import type { Positions } from "@/domains/gateway-policy/lib/chain";
import type { ExternalCallout, Stage } from "@/domains/gateway-policy/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { Disclosure } from "@/foundation/scene/Disclosure";
import { NumberInput } from "@/foundation/type/NumberInput";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";
import { PolicyPositionFields } from "./PolicyPositionFields";
import { PolicySheetHeader, type PolicySheetProps } from "./PolicySheetHeader";
import { StageFlow } from "./StageFlow";

type Props = PolicySheetProps & {
  stage: Stage;
  onStageChange?: (stage: Stage) => void;
  initial?: ExternalCallout;
  otherIds: string[];
  index?: number;
  start?: Positions;
  onApply: (item: ExternalCallout, position: number) => void;
};

export function CalloutSheet({
  stage,
  onStageChange,
  initial,
  otherIds,
  index,
  start,
  scope,
  scopeFields,
  onBack,
  saving = false,
  saveError,
  onApply,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const prefix = useId();
  const [item, setItem] = useState<ExternalCallout>(
    initial ?? { id: "", url: "" },
  );
  const [paramsText, setParamsText] = useState(
    () => JSON.stringify(initial?.params, null, 2) ?? "",
  );
  const [submitted, setSubmitted] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [positions, setPositions] = usePolicyPositions(scope);
  const defaultIndex = index ?? start?.[stage] ?? otherIds.length;
  const active = stageCallout(stage, item);
  const view = calloutView(stage, active);
  const credential = credentialView(item, initial);
  const errors = calloutErrors(stage, active, otherIds);
  const params = parseParams(paramsText);
  if (params.error) errors.params = params.error;
  const field = (key: keyof ExternalCallout) =>
    t(`gateway_policies.fields.${key}`);
  const option = (value: string) => t(`gateway_policies.options.${value}`);
  const error = (key: keyof ExternalCallout) =>
    errors[key] &&
    (submitted || key === "allow_mutations" || key === "timeout_ms") ? (
      <span role="alert" className="block text-xs text-destructive">
        {t(`gateway_policies.errors.${errors[key]}`)}
      </span>
    ) : null;
  const textField = (
    key: "id" | "url" | "credential_header" | "required_revision",
    placeholder?: string,
  ) => (
    <label htmlFor={prefix + key} className="block space-y-1.5 text-sm">
      {field(key)}
      <Input
        id={prefix + key}
        value={item[key] ?? ""}
        placeholder={placeholder}
        onChange={(e) => setItem({ ...item, [key]: e.target.value })}
      />
      {error(key)}
    </label>
  );
  const numberField = (key: keyof typeof limits | "timeout_ms") => {
    const max = key === "timeout_ms" ? view.timeoutMax : limits[key];
    const defaultValue =
      key === "timeout_ms" ? view.timeoutDefault : defaults[key];
    return (
      <label
        htmlFor={prefix + key}
        key={key}
        className="block space-y-1.5 text-sm"
      >
        {field(key)}
        <NumberInput
          id={prefix + key}
          value={item[key] ?? ""}
          min={0}
          max={max}
          placeholder={key === "timeout_ms" ? String(view.timeoutDefault) : "0"}
          onValueChange={(value) => setItem({ ...item, [key]: value })}
          onInvalidBlur={() =>
            setItem((current) => ({ ...current, [key]: undefined }))
          }
        />
        <span className="block text-xs text-muted-foreground">
          {t("gateway_policies.maximum", { default: defaultValue, max })}
        </span>
        {error(key)}
      </label>
    );
  };
  const check = (key: "allow_mutations" | "inspect_blocks", name: string) => {
    const inspecting = key === "inspect_blocks";
    const values = inspecting ? view.effectiveBlocks : view.mutations;
    const checked = values.includes(name);
    return (
      <label
        htmlFor={prefix + key + name}
        key={name}
        className="flex items-center gap-2 text-sm"
      >
        <Checkbox
          id={prefix + key + name}
          checked={checked}
          disabled={inspecting && checked && values.length <= 1}
          onCheckedChange={(next) =>
            setItem({
              ...item,
              [key]: next
                ? [...values, name]
                : values.filter((v) => v !== name),
            })
          }
        />
        {inspecting ? t(`gateway_policies.blocks.${name}`) : option(name)}
        {!inspecting &&
          view.choices.find((c) => c.name === name)?.restricted && (
            <span className="text-xs text-destructive">
              {t("gateway_policies.incompatible")}
            </span>
          )}
      </label>
    );
  };
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="flex w-full flex-col sm:max-w-xl">
        <PolicySheetHeader
          title={t(
            initial
              ? "gateway_policies.editCallout"
              : "gateway_policies.addCallout",
          )}
          description={t(
            initial
              ? "gateway_policies.fixedStage"
              : "gateway_policies.chooseStage",
          )}
          scope={scope}
          onBack={onBack}
          saving={saving}
        />
        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            if (!scope || saving) return;
            setSubmitted(true);
            if (Object.keys(errors).length) {
              if (
                Object.keys(errors).some(
                  (k) =>
                    ![
                      "id",
                      "url",
                      "credential",
                      "params",
                      "input",
                      "fail_mode",
                      "allow_mutations",
                    ].includes(k),
                )
              )
                setAdvanced(true);
              return;
            }
            const next = { ...active, fail_mode: view.failMode };
            if (params.value) next.params = params.value;
            else delete next.params;
            onApply(next, positions[stage] ?? defaultIndex);
          }}
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-1 py-2">
            {scopeFields}
            <fieldset className="min-w-0">
              <legend className="mb-1.5 text-sm">
                {t("gateway_policies.executionStage")}
              </legend>
              <StageFlow
                selected={stage}
                disabled={saving}
                onSelect={initial ? undefined : onStageChange}
              />
            </fieldset>
            <PolicyPositionFields
              name={item.id}
              rows={
                otherIds.length
                  ? [{ stages: [stage], ids: otherIds, defaultIndex }]
                  : []
              }
              positions={positions}
              onChange={setPositions}
              disabled={saving}
            />
            <div className="space-y-1">
              {textField("id", t("gateway_policies.idPlaceholder"))}
              <p className="text-xs text-muted-foreground">
                {t("gateway_policies.idHint")}
              </p>
            </div>
            {textField("url", t("gateway_policies.urlPlaceholder"))}
            <div className="space-y-1">
              <label
                htmlFor={`${prefix}credential`}
                className="block space-y-1.5 text-sm"
              >
                {field("credential")}
                <Input
                  id={`${prefix}credential`}
                  type="password"
                  autoComplete="new-password"
                  value={credential.value}
                  placeholder={
                    credential.keep
                      ? t("common.messages.leaveEmptyToKeepValue")
                      : t("gateway_policies.credentialPlaceholder")
                  }
                  onChange={(e) =>
                    setItem({
                      ...item,
                      credential: e.target.value || undefined,
                      clear_credential: undefined,
                    })
                  }
                />
                {error("credential")}
              </label>
              {credential.stored && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {credential.clearing &&
                    t("gateway_policies.credentialWillBeRemoved")}
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={() =>
                      setItem({
                        ...item,
                        credential: undefined,
                        clear_credential: !credential.clearing,
                      })
                    }
                  >
                    {credential.clearing
                      ? t("buttons.undo")
                      : t("gateway_policies.clearCredential")}
                  </Button>
                </div>
              )}
              {credential.warn && (
                <p className="text-xs text-muted-foreground">
                  {t("gateway_policies.identityChangeCredentialHint")}
                </p>
              )}
            </div>
            {view.inputs.length > 1 && (
              <div className="space-y-1.5 text-sm">
                <p>{field("input")}</p>
                <SegmentedControl
                  ariaLabel={field("input")}
                  value={view.input}
                  items={view.inputs.map((value) => ({
                    value,
                    label: option(value),
                  }))}
                  onValueChange={(input) => setItem({ ...item, input })}
                />
                <p className="text-xs text-muted-foreground">
                  {t("gateway_policies.inputHint")}
                </p>
              </div>
            )}
            {error("input")}
            <div className="space-y-1.5 text-sm">
              <p>{field("fail_mode")}</p>
              <SegmentedControl
                ariaLabel={field("fail_mode")}
                value={view.failMode}
                items={[
                  { value: "close", label: option("close") },
                  { value: "open", label: option("open") },
                ]}
                onValueChange={(fail_mode) => setItem({ ...item, fail_mode })}
              />
              {error("fail_mode")}
            </div>
            <p className="text-xs text-muted-foreground">
              {t("gateway_policies.failureHint")}
            </p>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">
                {field("allow_mutations")}
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {view.choices
                  .filter((c) => !c.restricted || c.checked)
                  .map((c) => check("allow_mutations", c.name))}
              </div>
              {error("allow_mutations")}
            </fieldset>
            <label
              htmlFor={`${prefix}params`}
              className="block space-y-1.5 text-sm"
            >
              {field("params")}
              <Textarea
                id={`${prefix}params`}
                className="font-mono"
                rows={3}
                value={paramsText}
                onChange={(e) => setParamsText(e.target.value)}
                placeholder={t("gateway_policies.paramsPlaceholder")}
              />
              <span className="block text-xs text-muted-foreground">
                {t("gateway_policies.paramsHint")}
              </span>
              {error("params")}
            </label>
            <Disclosure
              title={t("gateway_policies.advanced")}
              open={advanced || !!errors.timeout_ms}
              onOpenChange={setAdvanced}
              contentClassName="space-y-4"
            >
              {textField(
                "credential_header",
                t("gateway_policies.credentialHeaderPlaceholder"),
              )}
              {textField("required_revision")}
              {(Object.keys(listLimits) as (keyof typeof listLimits)[]).map(
                (key) => (
                  <label
                    htmlFor={prefix + key}
                    key={key}
                    className="block space-y-1.5 text-sm"
                  >
                    {field(key)}
                    <Textarea
                      id={prefix + key}
                      rows={2}
                      value={item[key]?.join("\n") ?? ""}
                      placeholder={t("gateway_policies.lines", {
                        max: listLimits[key],
                      })}
                      onChange={(e) =>
                        setItem({
                          ...item,
                          [key]: e.target.value
                            ? e.target.value.split("\n")
                            : [],
                        })
                      }
                    />
                    {error(key)}
                  </label>
                ),
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                {numberField("timeout_ms")}
                {numberField("max_inflight")}
                {numberField("max_request_bytes")}
              </div>
              <div className="space-y-1.5 text-sm">
                <p>{field("on_oversize")}</p>
                <SegmentedControl
                  ariaLabel={field("on_oversize")}
                  value={view.oversize}
                  items={[
                    { value: "reject", label: option("reject") },
                    { value: "truncate", label: option("truncate") },
                  ]}
                  onValueChange={(on_oversize) =>
                    setItem({ ...item, on_oversize })
                  }
                />
                {error("on_oversize")}
              </div>
              {view.output && (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">
                    {field("inspect_blocks")}
                  </legend>
                  <div className="flex flex-wrap gap-4">
                    {blocks.map((name) => check("inspect_blocks", name))}
                  </div>
                  {error("inspect_blocks")}
                </fieldset>
              )}
              {view.stream && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {streamFields.map(numberField)}
                </div>
              )}
            </Disclosure>
            {saveError && (
              <p role="alert" className="text-sm text-destructive">
                {saveError}
              </p>
            )}
          </div>
          <SheetFooter className="border-t pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onClose}
            >
              {t("buttons.cancel")}
            </Button>
            <Button type="submit" disabled={saving || !scope}>
              {t("buttons.save")}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
