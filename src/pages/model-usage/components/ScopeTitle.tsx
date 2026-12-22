import { NameWithType } from "@/pages/model-usage/components/NameWithType";
import type { ScopeHeading } from "@/pages/model-usage/lib/use-scope-heading";

/** The page title, a divider, then the scope's name and its type tag. */
export function ScopeTitle({ heading }: { heading: ScopeHeading }) {
  if (!heading.name) return <>{heading.title}</>;
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-4">
      <span className="shrink-0">{heading.title}</span>
      {/* A span, not the Separator's div, so it can sit inside a heading. */}
      <span aria-hidden className="h-6 w-px shrink-0 bg-muted-foreground/30" />
      <NameWithType
        className="font-normal"
        name={heading.name}
        title={heading.name}
        kind={heading.kind}
        tagClassName="bg-foreground/[0.07] px-1.5 py-0.5 text-sm leading-5 font-medium"
      />
    </span>
  );
}
