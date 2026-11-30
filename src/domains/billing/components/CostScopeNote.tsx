import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTranslation } from "@/foundation/lib/i18n";

const NOTES = [
  "department",
  "team",
  "overlap",
  "user",
  "additive",
  "ledger",
] as const;

/** How the dimensions add up: departments do, Teams overlap. */
export const CostScopeNote = () => {
  const { t } = useTranslation();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-8 px-1 underline"
        >
          {t("billing_cost.scope.title")}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 space-y-1.5 text-xs">
        {NOTES.map((note) => (
          <p key={note}>{t(`billing_cost.scope.${note}`)}</p>
        ))}
      </PopoverContent>
    </Popover>
  );
};
