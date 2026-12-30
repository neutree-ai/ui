import { Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetFooter } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { usePolicyPositions } from "@/domains/gateway-policy/hooks/use-policy-positions";
import {
  builtinErrors,
  builtinFields,
  builtinPayload,
  newBuiltin,
  pasteKeywords,
  piiTypes,
  prefixBytes,
} from "@/domains/gateway-policy/lib/builtin";
import {
  builtinPositions,
  type Direction,
  directionOf,
  directions,
  placeBuiltin,
  type Slot,
  suggestBuiltinId,
} from "@/domains/gateway-policy/lib/chain";
import type {
  BuiltinItem,
  GuardrailConfig,
  PiiType,
  PolicyChain,
} from "@/domains/gateway-policy/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";
import { PolicyPositionFields } from "./PolicyPositionFields";
import { PolicySheetHeader, type PolicySheetProps } from "./PolicySheetHeader";

type Props = PolicySheetProps & {
  builtin: BuiltinItem["builtin"];
  initial?: BuiltinItem;
  chain: PolicyChain;
  slot?: Slot;
  onApply: (chain: PolicyChain) => void;
};

export function BuiltinPolicySheet({
  builtin,
  initial,
  chain,
  slot,
  scope,
  scopeFields,
  onBack,
  saving = false,
  saveError,
  onApply,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const uid = useId();
  const [draft, setItem] = useState(() => initial ?? newBuiltin(builtin));
  const [autoId, setAutoId] = useState(!initial);
  const item = autoId
    ? { ...draft, id: suggestBuiltinId(chain, builtin) }
    : draft;
  const initialDirection = initial
    ? directionOf(chain, initial)
    : slot && slot.lane !== "request"
      ? "output"
      : directions[0];
  const [direction, setDirection] = useState<Direction>(initialDirection);
  const [submitted, setSubmitted] = useState(false);
  const {
    header: modifier,
    prompt,
    guard,
    canAdd,
    canRemove,
  } = builtinFields(item);
  const errors = builtinErrors(item);
  const [positions, setPositions] = usePolicyPositions(scope);
  const { rows, branches, hasOtherPrompt } = builtinPositions(
    chain,
    direction,
    initial,
    slot,
  );
  const result = placeBuiltin(chain, builtinPayload(item), direction, initial, {
    ...slot?.positions,
    ...positions,
  });
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const touch = (key: string) =>
    setTouched((previous) => new Set(previous).add(key));
  const error = (key: string) =>
    (submitted ||
      touched.has(key) ||
      (key.startsWith("keyword") && errors[key] !== "blank")) &&
    errors[key] ? (
      <span role="alert" className="block text-xs text-destructive">
        {t(`gateway_policies.errors.${errors[key]}`)}
      </span>
    ) : null;
  const option = (name: string) => t(`gateway_policies.options.${name}`);
  const field = (name: string) => t(`gateway_policies.fields.${name}`);
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="flex w-full flex-col sm:max-w-xl">
        <PolicySheetHeader
          title={t(`gateway_policies.types.${builtin}`)}
          description={t(`gateway_policies.descriptions.${builtin}`)}
          scope={scope}
          onBack={onBack}
          saving={saving}
        />
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            if (!scope || saving) return;
            setSubmitted(true);
            if (!Object.keys(errors).length && result.chain)
              onApply(result.chain);
          }}
        >
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-1 py-2 text-sm">
            {scopeFields}
            <label htmlFor={`${uid}id`} className="block space-y-1.5">
              {field("id")}
              <Input
                id={`${uid}id`}
                value={item.id}
                onChange={(e) => {
                  setAutoId(false);
                  setItem({ ...item, id: e.target.value });
                }}
              />
              {error("id")}
            </label>
            {modifier && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p>{field("headers")}</p>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {modifier.config.headers.length} / 8
                  </span>
                </div>
                <div className="flex gap-2 pr-10 text-xs font-medium">
                  <span className="flex-1">{field("headerName")}</span>
                  <span className="flex-1">{field("headerValue")}</span>
                </div>
                {modifier.config.headers.map((header, i) => {
                  const update = (patch: Partial<typeof header>) =>
                    setItem({
                      ...modifier,
                      config: {
                        headers: modifier.config.headers.map((h, j) =>
                          i === j ? { ...h, ...patch } : h,
                        ),
                      },
                    });
                  return (
                    <div key={i} className="flex items-start gap-2">
                      <div className="flex-1">
                        <Input
                          aria-label={field("headerName")}
                          placeholder="X-Tenant"
                          onBlur={() => touch(`name${i}`)}
                          value={header.name}
                          onChange={(e) => update({ name: e.target.value })}
                        />
                        {error(`name${i}`)}
                      </div>
                      <div className="flex-1">
                        <Input
                          aria-label={field("headerValue")}
                          placeholder="tenant-a"
                          onBlur={() => touch(`value${i}`)}
                          value={header.value}
                          onChange={(e) => update({ value: e.target.value })}
                        />
                        {error(`value${i}`)}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t("gateway_policies.removeHeader", {
                          row: i + 1,
                        })}
                        disabled={!canRemove}
                        onClick={() => {
                          setTouched(new Set());
                          setItem({
                            ...modifier,
                            config: {
                              headers: modifier.config.headers.filter(
                                (_, j) => i !== j,
                              ),
                            },
                          });
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  );
                })}
                <p className="text-xs text-muted-foreground">
                  {t("gateway_policies.plaintext")}
                </p>
                {error("headers")}
                <Button
                  type="button"
                  variant="outline"
                  disabled={!canAdd}
                  onClick={() =>
                    setItem({
                      ...modifier,
                      config: {
                        headers: [
                          ...modifier.config.headers,
                          { name: "", value: "" },
                        ],
                      },
                    })
                  }
                >
                  {t("gateway_policies.addHeader")}
                </Button>
              </div>
            )}
            {prompt && (
              <label htmlFor={`${uid}prefix`} className="block space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span>{field("prefix")}</span>
                  <span
                    className={`text-xs tabular-nums ${
                      prefixBytes(prompt.config.prefix) > 4096
                        ? "text-destructive"
                        : "text-muted-foreground"
                    }`}
                  >
                    {t("gateway_policies.prefixBytes", {
                      count: prefixBytes(prompt.config.prefix),
                    })}
                  </span>
                </div>
                <Textarea
                  id={`${uid}prefix`}
                  rows={7}
                  value={prompt.config.prefix}
                  onChange={(e) =>
                    setItem({ ...prompt, config: { prefix: e.target.value } })
                  }
                />
                {error("prefix")}
              </label>
            )}
            {guard && (
              <>
                <div className="space-y-1.5">
                  <p>{field("direction")}</p>
                  <SegmentedControl
                    ariaLabel={field("direction")}
                    items={directions.map((value) => ({
                      value,
                      label: option(value),
                    }))}
                    value={direction}
                    onValueChange={setDirection}
                  />
                </div>
                <GuardrailFields
                  config={guard.config}
                  update={(patch) =>
                    setItem({ ...guard, config: { ...guard.config, ...patch } })
                  }
                  error={error}
                  touch={touch}
                  direction={direction}
                />
              </>
            )}
            <PolicyPositionFields
              name={item.id}
              rows={rows}
              branches={branches}
              positions={positions}
              onChange={setPositions}
              promptHint={!!prompt && hasOtherPrompt}
              disabled={saving}
            />
            <div className="space-y-1.5 border-t pt-4">
              <p>{field("fail_mode")}</p>
              <SegmentedControl
                ariaLabel={field("fail_mode")}
                value={item.fail_mode}
                items={[
                  { value: "close", label: option("close") },
                  { value: "open", label: option("open") },
                ]}
                onValueChange={(fail_mode) => setItem({ ...item, fail_mode })}
              />
              <p className="text-xs text-muted-foreground">
                {t("gateway_policies.failureHint")}
              </p>
            </div>
            {submitted && result.error && (
              <p role="alert" className="text-destructive">
                {t(`gateway_policies.errors.${result.error}`, {
                  stage: t(`gateway_policies.stages.${result.stage}`),
                })}
              </p>
            )}
            {saveError && (
              <p role="alert" className="text-destructive">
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

const piiExamples: Record<PiiType, string> = {
  email: "a***@example.com",
  credit_card: "****-****-****-1234",
  cn_phone: "1xx****xxxx",
  cn_id_card: "1xx***********xxxx",
};

function GuardrailFields({
  config,
  update,
  error,
  touch,
  direction,
}: {
  config: GuardrailConfig;
  update: (patch: GuardrailConfig) => void;
  error: (key: string) => React.ReactNode;
  touch: (key: string) => void;
  direction: Direction;
}) {
  const { t } = useTranslation();
  const uid = useId();
  const { keywords, keyword_action, deny_message, pii_types, pii_action } =
    config;
  const option = (name: string) => t(`gateway_policies.options.${name}`);
  const field = (name: string) => t(`gateway_policies.fields.${name}`);

  return (
    <>
      <div className="space-y-3">
        <label
          htmlFor={`${uid}keywords`}
          className="flex items-center gap-2 font-medium"
        >
          <Checkbox
            id={`${uid}keywords`}
            checked={!!keywords}
            onCheckedChange={(checked) => {
              update(
                checked
                  ? { keywords: [""], keyword_action: "deny" }
                  : {
                      keywords: undefined,
                      keyword_action: undefined,
                      deny_message: undefined,
                    },
              );
            }}
          />
          {field("keywords")}
        </label>
        {keywords && (
          <div className="space-y-3 pl-6">
            <KeywordRows
              touch={touch}
              rows={keywords}
              onChange={(rows) => update({ keywords: rows })}
              error={error}
            />
            <div>
              <SegmentedControl
                ariaLabel={field("keyword_action")}
                value={keyword_action}
                items={[
                  { value: "deny", label: option("deny") },
                  { value: "audit", label: option("audit") },
                ]}
                onValueChange={(keyword_action) => update({ keyword_action })}
              />
              {error("keyword_action")}
            </div>
            {keyword_action === "deny" && (
              <>
                <label htmlFor={`${uid}deny`} className="block space-y-1.5">
                  {field("deny_message")}
                  <Textarea
                    id={`${uid}deny`}
                    rows={2}
                    placeholder={t("gateway_policies.defaultDeny")}
                    value={deny_message ?? ""}
                    onChange={(e) => update({ deny_message: e.target.value })}
                  />
                  {error("deny_message")}
                </label>
                {direction !== "input" && (
                  <p className="rounded-md bg-muted p-3">
                    {t("gateway_policies.streamingDeny")}
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>
      <div className="space-y-3">
        <label
          htmlFor={`${uid}pii`}
          className="flex items-center gap-2 font-medium"
        >
          <Checkbox
            id={`${uid}pii`}
            checked={!!pii_types}
            onCheckedChange={(checked) =>
              update(
                checked
                  ? { pii_types: [], pii_action: "mask" }
                  : { pii_types: undefined, pii_action: undefined },
              )
            }
          />
          {field("pii_types")}
        </label>
        {pii_types && (
          <div className="space-y-3 pl-6">
            {piiTypes.map((type) => (
              <label
                htmlFor={uid + type}
                className="flex items-center gap-2"
                key={type}
              >
                <Checkbox
                  id={uid + type}
                  checked={pii_types.includes(type)}
                  onCheckedChange={(checked) =>
                    update({
                      pii_types: checked
                        ? [...pii_types, type]
                        : pii_types.filter((k) => k !== type),
                    })
                  }
                />
                <span>{option(type)}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {piiExamples[type]}
                </span>
              </label>
            ))}
            {error("pii_types")}
            <SegmentedControl
              ariaLabel={field("pii_action")}
              value={pii_action}
              items={[
                { value: "mask", label: option("mask") },
                { value: "audit", label: option("audit") },
              ]}
              onValueChange={(pii_action) => update({ pii_action })}
            />
            {error("pii_action")}
          </div>
        )}
      </div>
      {error("detection")}
      <p className="text-xs text-muted-foreground">
        {t("gateway_policies.auditHint")}
      </p>
    </>
  );
}

function KeywordRows({
  rows,
  onChange,
  error,
  touch,
}: {
  touch: (key: string) => void;
  rows: string[];
  onChange: (next: string[]) => void;
  error: (key: string) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const uid = useId();
  const insert = (index: number) => {
    if (rows.length >= 32) return;
    const next = rows.slice();
    next.splice(index, 0, "");
    onChange(next);
    requestAnimationFrame(() => document.getElementById(uid + index)?.focus());
  };
  return (
    <div className="space-y-2">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{t("gateway_policies.keywordHint")}</span>
        <span>{rows.length} / 32</span>
      </div>
      {rows.map((word, i) => (
        <div key={i} className="flex items-start gap-2">
          <span className="w-5 pt-2 text-right text-xs text-muted-foreground">
            {i + 1}
          </span>
          <div className="min-w-0 flex-1">
            <Input
              onBlur={() => touch(`keyword${i}`)}
              id={uid + i}
              aria-label={t("gateway_policies.fields.keyword", { row: i + 1 })}
              value={word}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                insert(i + 1);
              }}
              onChange={(e) =>
                onChange(rows.map((x, j) => (j === i ? e.target.value : x)))
              }
              onPaste={(e) => {
                const text = e.clipboardData.getData("text");
                if (!/[\r\n]/.test(text)) return;
                e.preventDefault();
                const { selectionStart, selectionEnd } = e.currentTarget;
                onChange(
                  pasteKeywords(
                    rows,
                    i,
                    text,
                    selectionStart ?? 0,
                    selectionEnd ?? word.length,
                  ),
                );
              }}
            />
            {error(`keyword${i}`)}
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={rows.length === 1}
            aria-label={t("gateway_policies.removeKeyword", { row: i + 1 })}
            onClick={() => onChange(rows.filter((_, j) => i !== j))}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      {error("keywords")}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={rows.length >= 32}
        onClick={() => insert(rows.length)}
      >
        {t("gateway_policies.addKeyword")}
      </Button>
    </div>
  );
}
