import type { ReactNode } from "react";
import { badgeVariants } from "@/components/ui/badge";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import type { NameKind } from "@/pages/model-usage/lib/usage-series";

const TYPE_TAG_KEYS: Record<NameKind, string> = {
  department: "model_usage.typeTag.department",
  team: "model_usage.typeTag.team",
  scenario: "model_usage.typeTag.scenario",
  application: "model_usage.typeTag.application",
  user: "model_usage.typeTag.user",
};

/** The small grey tag that says what a name is, such as "Team". */
function TypeTag({ kind, className }: { kind: NameKind; className?: string }) {
  const { t } = useTranslation();
  return (
    // A span, not the Badge's div, so it can sit inside a heading.
    <span
      className={cn(
        badgeVariants({ variant: "secondary" }),
        "shrink-0 border-transparent px-1 py-0 text-[10px] font-normal leading-4 text-muted-foreground",
        className,
      )}
    >
      {t(TYPE_TAG_KEYS[kind])}
    </span>
  );
}

/**
 * A name followed by its type tag. A long name is clipped; the tag stays
 * whole.
 */
export function NameWithType({
  name,
  kind,
  title,
  className,
  tagClassName,
}: {
  name: ReactNode;
  kind?: NameKind;
  /** The full text, when the name may be clipped. */
  title?: string;
  className?: string;
  tagClassName?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <span className="min-w-0 truncate" title={title}>
        {name}
      </span>
      {kind ? <TypeTag kind={kind} className={tagClassName} /> : null}
    </span>
  );
}
