import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type {
  PositionRow,
  Positions,
} from "@/domains/gateway-policy/lib/chain";
import { useTranslation } from "@/foundation/lib/i18n";

import { InferenceFork } from "./StageFlow";

type Props = {
  name: string;
  rows: PositionRow[];
  branches?: PositionRow[];
  positions: Positions;
  onChange: (positions: Positions) => void;
  promptHint?: boolean;
  disabled?: boolean;
};

export function PolicyPositionFields({
  name,
  rows,
  branches = [],
  positions,
  onChange,
  promptHint,
  disabled,
}: Props) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  if (!rows.length && !branches.length) return null;
  const renderRow = ({ stages, ids, defaultIndex }: PositionRow) => {
    const stage = stages[0];
    const label = t(
      `gateway_policies.stages.${stages.length > 1 ? "output" : stage}`,
    );
    const current = positions[stage] ?? defaultIndex;
    const move = (to: number) => {
      const next = { ...positions };
      for (const key of stages) {
        if (to === defaultIndex) delete next[key];
        else next[key] = to;
      }
      onChange(next);
    };
    const displayName = name || t("gateway_policies.currentPolicy");
    const folded = ids.length > 5 && !expanded;
    const nodes = [...ids];
    nodes.splice(current, 0, displayName);
    return (
      <div key={stage} className="min-w-0 space-y-1">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <ol aria-label={label} className="ml-1.5 border-l-2 border-border">
          {nodes.map((id, i) => {
            if (folded && Math.abs(i - current) > 1) return null;
            const here = i === current;
            const hint = t(
              i < current
                ? "gateway_policies.moveBefore"
                : "gateway_policies.moveAfter",
              { id },
            );
            return (
              <li
                key={here ? "current" : `peer:${id}`}
                className="relative py-1 pl-4"
              >
                <span
                  aria-hidden
                  className={
                    here
                      ? "absolute -left-[7px] top-1/2 size-3 -translate-y-1/2 rounded-full bg-primary ring-2 ring-background"
                      : "absolute -left-[7px] top-1/2 size-3 -translate-y-1/2 rounded-full border-2 border-border bg-background"
                  }
                />
                {here ? (
                  <div className="flex items-center gap-1 rounded-md border border-primary/40 bg-primary/5 min-h-11 px-2 py-2 text-primary">
                    <span className="min-w-0 flex-1 break-all font-medium">
                      {displayName}
                    </span>
                    {ids.length > 0 &&
                      ([-1, 1] as const).map((delta) => (
                        <Button
                          key={delta}
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          disabled={
                            disabled ||
                            current + delta < 0 ||
                            current + delta > ids.length
                          }
                          aria-label={t(
                            delta < 0
                              ? "gateway_policies.up"
                              : "gateway_policies.down",
                            { id: displayName },
                          )}
                          onClick={() => move(current + delta)}
                        >
                          {delta < 0 ? <ArrowUp /> : <ArrowDown />}
                        </Button>
                      ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label={hint}
                    disabled={disabled}
                    onClick={() => move(i)}
                    className="group flex w-full items-center gap-1 rounded-md border border-border bg-background px-3 py-2 text-left text-sm text-muted-foreground hover:border-primary hover:bg-muted/50 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="truncate">{id}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    );
  };
  return (
    <fieldset className="min-w-0 space-y-1.5 text-sm">
      <legend>{t("gateway_policies.position")}</legend>
      {rows.map(renderRow)}
      {branches.length > 0 && (
        <InferenceFork>{branches.map(renderRow)}</InferenceFork>
      )}
      {!expanded &&
        [...rows, ...branches].some((row) => row.ids.length > 5) && (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={() => setExpanded(true)}
          >
            {t("gateway_policies.showAll")}
          </Button>
        )}
      {promptHint && (
        <p className="text-xs text-muted-foreground">
          {t("gateway_policies.promptOrderHint")}
        </p>
      )}
    </fieldset>
  );
}
