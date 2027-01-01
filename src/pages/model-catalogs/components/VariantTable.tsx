import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { variantRows } from "@/domains/model-catalog/lib/model-catalog-display-variants";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import type { RecipeVariant } from "@/foundation/recipe/types";
import { EmptyValue } from "@/foundation/type/EmptyValue";

type Props = {
  variants: Record<string, RecipeVariant>;
  selectedVariant: string;
  onSelect: (variant: string) => void;
};

export const VariantTable = ({
  variants,
  selectedVariant,
  onSelect,
}: Props) => {
  const { t } = useTranslation();
  const rows = variantRows(variants);
  if (rows.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-[var(--nt-radius-card)] border border-[var(--nt-stroke-neutral-trans-2)]">
      <Table data-testid="variant-selector-table">
        <TableHeader>
          <TableRow>
            <TableHead className="w-10" />
            <TableHead>
              {t("model_catalogs.recipe.profile", "Profile")}
            </TableHead>
            <TableHead>{t("common.fields.intent", "Intent")}</TableHead>
            <TableHead>{t("common.fields.resources", "Resources")}</TableHead>
            <TableHead>
              {t("model_catalogs.recipe.vramMin", "Min VRAM")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const { key } = row;
            const isSelected = key === selectedVariant;
            return (
              <TableRow
                key={key}
                data-state={isSelected ? "selected" : undefined}
                className="cursor-pointer"
                onClick={() => onSelect(key)}
              >
                <TableCell>
                  <input
                    type="radio"
                    aria-label={t(
                      "model_catalogs.recipe.selectProfile",
                      "Select {{profile}} profile",
                      { profile: key },
                    )}
                    checked={isSelected}
                    onChange={() => onSelect(key)}
                    className="size-4 cursor-pointer accent-[var(--nt-fill-outstanding-base)]"
                  />
                </TableCell>
                <TableCell className="font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    {key}
                    {row.isDefault ? (
                      <span
                        aria-hidden="true"
                        title={t(
                          "model_catalogs.recipe.defaultProfile",
                          "Default profile",
                        )}
                        className="text-[var(--nt-fill-outstanding-base)]"
                      >
                        ★
                      </span>
                    ) : null}
                  </span>
                </TableCell>
                <TableCell className="max-w-[360px] text-muted-foreground">
                  {row.description ?? <EmptyValue />}
                </TableCell>
                <TableCell>{row.resources ?? <EmptyValue />}</TableCell>
                <TableCell
                  className={cn(
                    "whitespace-nowrap",
                    row.vramMinimum && "font-medium",
                  )}
                  title={
                    row.vramMinimum
                      ? t("common.messages.vramSource", {
                          gb: row.vramMinimum.declaredGb,
                        })
                      : undefined
                  }
                >
                  {row.vramMinimum?.label ?? <EmptyValue />}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};
