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
import { ApiKeyLabel } from "@/domains/api-key/components/ApiKeyLabel";
import {
  type ApiKeySearchCandidate,
  apiKeyFilterLabelProps,
  matchesApiKeyQuery,
} from "@/domains/api-key/lib/api-key-search";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";

// cmdk item value for the no-filter entry; NUL prefix keeps it distinct from key ids.
const ALL_VALUE = "\u0000all";

type Props = {
  /** Selected API key id; "" means all API keys. */
  value: string;
  onChange: (value: string) => void;
  /** Loaded workspace API keys, in display order. */
  options: ApiKeySearchCandidate[];
  className?: string;
  "data-testid"?: string;
};

/**
 * Searchable API key filter for the access log.
 *
 * Filters loaded API keys locally by display name, technical name, description,
 * or id without submitting unmatched free text. Keeps an unlisted selected key
 * (e.g. a deleted or URL-seeded key) visible in the trigger and at the top of
 * the list so it can be cleared.
 */
export const ApiKeyFilter = ({
  value,
  onChange,
  options,
  className,
  "data-testid": testId = "api-key-filter",
}: Props) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selectedKey = options.find((key) => key.id === value);
  const candidates: ApiKeySearchCandidate[] =
    value && !selectedKey ? [{ id: value }, ...options] : options;

  const query = search.trim();
  const visible = query
    ? candidates.filter((key) => matchesApiKeyQuery(key, query))
    : candidates;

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
          aria-label={t("ai_traces.filters.apiKey")}
          data-testid={testId}
          className={cn(
            "h-8 w-[200px] flex justify-between font-normal",
            !value && "text-muted-foreground",
            className,
          )}
        >
          {value ? (
            <span className="min-w-0 flex-1 overflow-hidden text-left">
              {selectedKey ? (
                <ApiKeyLabel
                  {...apiKeyFilterLabelProps(selectedKey)}
                  variant="inline"
                />
              ) : (
                <ApiKeyLabel name={value} variant="inline" />
              )}
            </span>
          ) : (
            <span className="min-w-0 flex-1 truncate text-left">
              {t("ai_traces.filters.allApiKeys")}
            </span>
          )}
          <ChevronsUpDown className="shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={t("ai_traces.filters.apiKeySearch")}
            className="h-9"
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>{t("ai_traces.filters.apiKeyEmpty")}</CommandEmpty>
            <CommandGroup>
              {!query && (
                <CommandItem value={ALL_VALUE} onSelect={() => select("")}>
                  {t("ai_traces.filters.allApiKeys")}
                  <Check
                    className={cn(
                      "ml-auto shrink-0",
                      value ? "opacity-0" : "opacity-100",
                    )}
                  />
                </CommandItem>
              )}
              {visible.map((key) => (
                <CommandItem
                  key={key.id}
                  value={key.id}
                  onSelect={() => select(key.id)}
                  className="items-start"
                >
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <ApiKeyLabel {...apiKeyFilterLabelProps(key)} />
                  </div>
                  <Check
                    className={cn(
                      "ml-auto mt-0.5 shrink-0",
                      key.id === value ? "opacity-100" : "opacity-0",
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
