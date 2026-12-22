import { Check, ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";

// cmdk item value for the no-filter entry; NUL prefix keeps it distinct from model names.
const ALL_VALUE = "\u0000all";

type Props = {
  /** Selected model name; "" means all models. */
  value: string;
  onChange: (value: string) => void;
  /** Loaded model names, in display order. */
  options: string[];
  className?: string;
  "data-testid"?: string;
};

/**
 * Searchable model filter shared by Model Usage and Cost views.
 *
 * Filters loaded model names locally by case-insensitive substring without
 * submitting unmatched free text. Preserves an unlisted selected model in the
 * trigger and at the top of the list when switching scope/range so it can be
 * inspected and cleared.
 */
export const ModelFilter = ({
  value,
  onChange,
  options,
  className,
  "data-testid": testId,
}: Props) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const uniqueOptions = Array.from(new Set(options));
  const models =
    value && !uniqueOptions.includes(value)
      ? [value, ...uniqueOptions]
      : uniqueOptions;

  const query = search.trim().toLowerCase();
  const visible = query
    ? models.filter((name) => name.toLowerCase().includes(query))
    : models;

  const select = (next: string) => {
    onChange(next === value ? "" : next);
    setOpen(false);
    setSearch("");
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={t("model_usage.filters.model")}
          data-testid={testId}
          className={cn(
            "h-8 w-[220px] flex justify-between font-normal",
            !value && "text-muted-foreground",
            className,
          )}
        >
          <span className="min-w-0 flex-1 truncate text-left">
            {value || t("model_usage.filters.allModels")}
          </span>
          <ChevronsUpDown className="shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={t("model_usage.filters.modelSearch")}
            className="h-9"
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>{t("model_usage.filters.modelEmpty")}</CommandEmpty>
            <CommandGroup>
              {!query && (
                <CommandItem value={ALL_VALUE} onSelect={() => select("")}>
                  {t("model_usage.filters.allModels")}
                  <Check
                    className={cn(
                      "ml-auto shrink-0",
                      value ? "opacity-0" : "opacity-100",
                    )}
                  />
                </CommandItem>
              )}
              {visible.map((name) => (
                <CommandItem
                  key={name}
                  value={name}
                  onSelect={() => select(name)}
                >
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  <Check
                    className={cn(
                      "ml-auto shrink-0",
                      name === value ? "opacity-100" : "opacity-0",
                    )}
                  />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};
