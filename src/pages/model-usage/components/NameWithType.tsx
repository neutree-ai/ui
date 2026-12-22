import type { ReactNode } from "react";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import type { NameKind } from "@/pages/model-usage/lib/usage-series";

const TYPE_TAG_KEYS: Record<NameKind, string> = {
  department: "model_usage.group.kinds.OrgUnit",
  team: "model_usage.group.kinds.Team",
  scenario: "organization.values.project",
  application: "model_usage.group.kinds.ServiceAccount",
  user: "model_usage.group.kinds.User",
};

type TagSize = "sm" | "md";

// "md" sits in the page heading, where the muted background of "sm" is
// near-invisible on the page background.
const TAG_SIZE_CLASSES: Record<TagSize, string> = {
  sm: "bg-muted px-1 py-0 text-[10px] font-normal leading-4",
  md: "bg-foreground/[0.07] px-1.5 py-0.5 text-sm font-medium leading-5",
};

/** The small grey tag that says what a name is, such as "Team". */
function TypeTag({ kind, size }: { kind: NameKind; size: TagSize }) {
  const { t } = useTranslation();
  return (
    // A span, not the Badge's div, so it can sit inside a heading.
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md border border-transparent text-muted-foreground",
        TAG_SIZE_CLASSES[size],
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
  title = typeof name === "string" ? name : undefined,
  size = "sm",
  className,
}: {
  name: ReactNode;
  kind?: NameKind;
  /** The full text, when the name may be clipped. */
  title?: string;
  size?: TagSize;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <span className="min-w-0 truncate" title={title}>
        {name}
      </span>
      {kind ? <TypeTag kind={kind} size={size} /> : null}
    </span>
  );
}
