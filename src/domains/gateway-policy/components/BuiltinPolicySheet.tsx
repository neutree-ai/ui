import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  builtinErrors,
  builtinFields,
  builtinPayload,
  keywordLineIssue,
  newBuiltin,
  parseKeywordText,
  piiTypes,
  prefixBytes,
} from "@/domains/gateway-policy/lib/builtin";
import {
  availability,
  type Direction,
  directionOf,
  directions,
  placeBuiltin,
  suggestBuiltinId,
} from "@/domains/gateway-policy/lib/chain";
import { samePolicyValue } from "@/domains/gateway-policy/lib/policies";
import type {
  BuiltinItem,
  GuardrailConfig,
  PolicyChain,
} from "@/domains/gateway-policy/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";

type Props = {
  builtin: BuiltinItem["builtin"];
  initial?: BuiltinItem;
  chain: PolicyChain;
  saving?: boolean;
  saveError?: string;
  onApply: (chain: PolicyChain) => void;
  onClose: () => void;
};

export function BuiltinPolicySheet({
  builtin,
  initial,
  chain,
  saving = false,
  saveError,
  onApply,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const uid = useId();
  const [item, setItem] = useState(
    () => initial ?? newBuiltin(builtin, suggestBuiltinId(chain, builtin)),
  );
  const [baseline] = useState(
    () => initial ?? newBuiltin(builtin, suggestBuiltinId(chain, builtin)),
  );
  const { available, full } = availability(chain, initial);
  const initialDirection = initial ? directionOf(chain, initial) : available[0];
  const [direction, setDirection] = useState<Direction>(initialDirection);
  const [submitted, setSubmitted] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const {
    header: modifier,
    prompt,
    guard,
    canAdd,
    canRemove,
  } = builtinFields(item);
  const errors = builtinErrors(item);
  const result = placeBuiltin(chain, builtinPayload(item), direction, initial);
  const error = (key: string) =>
    submitted && errors[key] ? (
      <span role="alert" className="block text-xs text-destructive">
        {t(`gateway_policies.errors.${errors[key]}`)}
      </span>
    ) : null;
  const option = (name: string) => t(`gateway_policies.options.${name}`);
  const field = (name: string) => t(`gateway_policies.fields.${name}`);
  const dirty =
    !samePolicyValue(item, baseline) || direction !== initialDirection;
  const requestClose = () => {
    if (dirty) setConfirmClose(true);
    else onClose();
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      <SheetContent className="flex w-full flex-col sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{t(`gateway_policies.types.${builtin}`)}</SheetTitle>
          <SheetDescription>
            {t(`gateway_policies.descriptions.${builtin}`)}
          </SheetDescription>
        </SheetHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
            if (!Object.keys(errors).length && result.chain)
              onApply(result.chain);
          }}
        >
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-1 py-2 text-sm">
            <label htmlFor={`${uid}id`} className="block space-y-1.5">
              {field("id")}
              <Input
                id={`${uid}id`}
                value={item.id}
                onChange={(e) => setItem({ ...item, id: e.target.value })}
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
                          placeholder={field("headerName")}
                          value={header.name}
                          onChange={(e) => update({ name: e.target.value })}
                        />
                        {error(`name${i}`)}
                      </div>
                      <div className="flex-1">
                        <Input
                          aria-label={field("headerValue")}
                          placeholder={field("headerValue")}
                          value={header.value}
                          onChange={(e) => update({ value: e.target.value })}
                        />
                        {error(`value${i}`)}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={!canRemove}
                        onClick={() =>
                          setItem({
                            ...modifier,
                            config: {
                              headers: modifier.config.headers.filter(
                                (_, j) => i !== j,
                              ),
                            },
                          })
                        }
                      >
                        {t("gateway_policies.remove")}
                      </Button>
                    </div>
                  );
                })}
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
                      disabled: !available.includes(value),
                    }))}
                    value={direction}
                    onValueChange={setDirection}
                  />
                  {full
                    .filter((stage) => stage !== "ingress")
                    .map((stage) => (
                      <p key={stage} className="text-xs text-muted-foreground">
                        {t("gateway_policies.errors.full", {
                          stage: t(`gateway_policies.stages.${stage}`),
                        })}
                      </p>
                    ))}
                </div>
                <GuardrailFields
                  config={guard.config}
                  update={(patch) =>
                    setItem({ ...guard, config: { ...guard.config, ...patch } })
                  }
                  error={error}
                  direction={direction}
                  submitted={submitted}
                />
              </>
            )}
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
            {confirmClose ? (
              <div className="flex w-full flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">
                  {t("gateway_policies.discardPrompt")}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={saving}
                    onClick={() => setConfirmClose(false)}
                  >
                    {t("buttons.cancel")}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={saving}
                    onClick={onClose}
                  >
                    {t("gateway_policies.discardChanges")}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={requestClose}
                >
                  {t("buttons.cancel")}
                </Button>
                <Button type="submit" disabled={saving}>
                  {t("buttons.save")}
                </Button>
              </>
            )}
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function GuardrailFields({
  config,
  update,
  error,
  direction,
  submitted,
}: {
  config: GuardrailConfig;
  update: (patch: GuardrailConfig) => void;
  error: (key: string) => React.ReactNode;
  direction: Direction;
  submitted: boolean;
}) {
  const { t } = useTranslation();
  const uid = useId();
  const { keywords, keyword_action, deny_message, pii_types, pii_action } =
    config;
  const [keywordText, setKeywordText] = useState(() =>
    (keywords ?? []).join("\n"),
  );
  const [keywordTouched, setKeywordTouched] = useState(false);
  const option = (name: string) => t(`gateway_policies.options.${name}`);
  const field = (name: string) => t(`gateway_policies.fields.${name}`);
  const lineIssue = keywords ? keywordLineIssue(keywordText) : null;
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
              setKeywordText("");
              setKeywordTouched(false);
              update(
                checked
                  ? { keywords: [], keyword_action: "deny" }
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
          <>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{t("gateway_policies.lines", { max: 32 })}</span>
                <span
                  className={`tabular-nums ${
                    keywords.length > 32 ? "text-destructive" : ""
                  }`}
                >
                  {keywords.length} / 32
                </span>
              </div>
              <Textarea
                rows={5}
                aria-label={field("keyword")}
                placeholder={t("gateway_policies.keywordLinesPlaceholder")}
                value={keywordText}
                onBlur={() => setKeywordTouched(true)}
                onChange={(e) => {
                  const next = e.target.value;
                  setKeywordText(next);
                  update({ keywords: parseKeywordText(next) });
                }}
              />
              {(submitted || keywordTouched) && lineIssue ? (
                <span role="alert" className="block text-xs text-destructive">
                  {t(`gateway_policies.keywordLineErrors.${lineIssue.code}`, {
                    line: lineIssue.line,
                  })}
                </span>
              ) : (
                error("keywords")
              )}
            </div>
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
          </>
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
          <>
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
                {option(type)}{" "}
                <span className="text-muted-foreground">
                  {t(`gateway_policies.samples.${type}`)}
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
          </>
        )}
      </div>
      {error("detection")}
      <p className="text-xs text-muted-foreground">
        {t("gateway_policies.auditHint")}
      </p>
    </>
  );
}
