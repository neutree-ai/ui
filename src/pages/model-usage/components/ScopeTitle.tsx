import { Separator } from "@/components/ui/separator";
import { NameWithType } from "@/pages/model-usage/components/NameWithType";
import type { ScopeHeading } from "@/pages/model-usage/lib/use-scope-heading";

/** The page title, a divider, then the scope's name and its type tag. */
export function ScopeTitle({ heading }: { heading: ScopeHeading }) {
  if (!heading.name) return <>{heading.title}</>;
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-4">
      <span className="shrink-0">{heading.title}</span>
      {/* A span, not the Separator's div, so it can sit inside a heading. */}
      <Separator
        asChild
        orientation="vertical"
        className="h-6 bg-muted-foreground/30"
      >
        <span />
      </Separator>
      <NameWithType
        className="font-normal"
        name={heading.name}
        kind={heading.kind}
        size="md"
      />
    </span>
  );
}
