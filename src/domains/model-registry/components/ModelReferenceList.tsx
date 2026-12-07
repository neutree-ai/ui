import { modelReferenceItems } from "@/domains/model-registry/lib/model-registry-display-models";
import { useTranslation } from "@/foundation/lib/i18n";
import type { ModelReference } from "@/foundation/types/model-types";

/** What still points at a model: kind, workspace and name of each, with the
 * recipe variant and the endpoint's phase in the server's own words. */
const referencePhaseClassName = (serving: boolean) =>
  serving
    ? "ml-2 text-muted-foreground"
    : "ml-2 text-amber-600 dark:text-amber-500";

export const ModelReferenceList = ({
  references,
}: {
  references: ModelReference[];
}) => {
  const { t } = useTranslation();

  if (!references.length) return null;

  return (
    <ul className="mt-2 space-y-2" data-testid="model-references">
      {modelReferenceItems(references).map((item) => (
        <li
          key={item.key}
          className="rounded-[var(--nt-radius-input)] bg-[var(--nt-fill-neutral-opaque-1)] px-3 py-2 text-sm"
        >
          <span className="font-medium">{item.kind}</span>
          <span className="mx-1 text-muted-foreground">/</span>
          <span>{item.workspace}</span>
          <span className="mx-1 text-muted-foreground">/</span>
          <span>{item.name}</span>
          {item.variant ? (
            <span className="ml-2 text-muted-foreground">
              {t("model_registries.models.delete.variant", {
                variant: item.variant,
              })}
            </span>
          ) : null}
          {item.phase ? (
            <span
              className={referencePhaseClassName(item.serving)}
              data-testid={`model-reference-phase-${item.phase}`}
            >
              {item.phase}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
};
