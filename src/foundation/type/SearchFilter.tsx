import { Check, ChevronsUpDown } from "lucide-react";
import {
  type ButtonHTMLAttributes,
  forwardRef,
  type ReactNode,
  useState,
} from "react";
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
import { cn } from "@/foundation/lib/utils";

// cmdk item values of the no-filter and as-typed entries; the NUL prefix keeps
// them apart from listed values.
const ALL_VALUE = "\u0000all";
const TYPED_PREFIX = "\u0000typed:";

export type SearchFilterOption = {
  value: string;
  /** Shown beside the value, to tell apart options that share it. */
  tag?: string;
  /** Texts the search matches; the value alone when absent. */
  searchTexts?: string[];
  /** The list row, when it shows more than the value. May be several lines. */
  content?: ReactNode;
  /** The closed control, when it shows something other than the value. */
  selectedContent?: ReactNode;
  /** Listed only when a search matches it. */
  searchOnly?: boolean;
};

type Props = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "value" | "onChange"
> & {
  /** Selected value; "" means no filter. */
  value?: string;
  onChange?: (value: string) => void;
  /** Values to pick from, in display order. */
  options: SearchFilterOption[];
  /** What the filter is, for assistive tech. */
  label: string;
  /** Text of the no-filter entry, also shown on the closed control. */
  allLabel: string;
  searchPlaceholder: string;
  /** Shown when nothing matches the search. */
  emptyLabel?: string;
  /** Offer the typed text itself when it is not a listed value. */
  allowTyped?: boolean;
  /** Shown under the list, e.g. to say the list is incomplete. */
  notice?: string;
  "data-testid"?: string;
};

/**
 * Toolbar filter that picks one value from a searchable list.
 *
 * The list narrows by case-insensitive substring. A selected value that is not
 * listed (a deleted record, a value from the URL) stays in the list, so the
 * control still says what it filters by and can be cleared.
 *
 * Other props and the ref go to the trigger button, so it also works as a form field.
 */
export const SearchFilter = forwardRef<HTMLButtonElement, Props>(
  (
    {
      value = "",
      onChange,
      options,
      label,
      allLabel,
      searchPlaceholder,
      emptyLabel,
      allowTyped = false,
      notice,
      className,
      ...triggerProps
    },
    ref,
  ) => {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");

    const selected = options.find((option) => option.value === value);
    const listed = value && !selected ? [{ value }, ...options] : options;

    // cmdk's own filter ranks by match score, which would put the as-typed entry
    // ahead of the listed values it is a fallback for. Filter here instead, so
    // the listed matches come first and Enter picks one of them.
    const typed = search.trim();
    const query = typed.toLowerCase();
    const visible = query
      ? listed.filter((option) =>
          (option.searchTexts ?? [option.value]).some((text) =>
            text.toLowerCase().includes(query),
          ),
        )
      : listed.filter((option) => !option.searchOnly);
    const showTyped =
      allowTyped &&
      typed !== "" &&
      !listed.some((option) => option.value === typed);

    const select = (next: string) => {
      onChange?.(next === value ? "" : next);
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
            {...triggerProps}
            ref={ref}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label={label}
            className={cn(
              "flex justify-between font-normal",
              !value && "text-muted-foreground",
              className,
            )}
          >
            <span className="min-w-0 flex-1 truncate text-left">
              {value ? (selected?.selectedContent ?? value) : allLabel}
            </span>
            <ChevronsUpDown className="shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[320px] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder={searchPlaceholder}
              className="h-9"
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              {emptyLabel && <CommandEmpty>{emptyLabel}</CommandEmpty>}
              <CommandGroup>
                {!query && (
                  <CommandItem value={ALL_VALUE} onSelect={() => select("")}>
                    {allLabel}
                    <Check
                      className={cn(
                        "ml-auto shrink-0",
                        value ? "opacity-0" : "opacity-100",
                      )}
                    />
                  </CommandItem>
                )}
                {visible.map((option) => (
                  <OptionItem
                    key={`${option.tag ?? ""}/${option.value}`}
                    itemValue={`${option.tag ?? ""}/${option.value}`}
                    option={option}
                    checked={option.value === value}
                    onSelect={select}
                  />
                ))}
                {showTyped && (
                  <OptionItem
                    itemValue={TYPED_PREFIX + typed}
                    option={{ value: typed }}
                    checked={false}
                    onSelect={select}
                  />
                )}
              </CommandGroup>
            </CommandList>
            {notice && (
              <p className="border-t px-3 py-2 text-xs text-muted-foreground">
                {notice}
              </p>
            )}
          </Command>
        </PopoverContent>
      </Popover>
    );
  },
);

const OptionItem = ({
  itemValue,
  option,
  checked,
  onSelect,
}: {
  itemValue: string;
  option: SearchFilterOption;
  checked: boolean;
  onSelect: (value: string) => void;
}) => (
  <CommandItem
    value={itemValue}
    onSelect={() => onSelect(option.value)}
    // The check mark sits on the first line of a row with several.
    className={cn(option.content && "items-start")}
  >
    <span className="min-w-0 flex-1 truncate">
      {option.content ?? option.value}
    </span>
    {option.tag && (
      <span className="shrink-0 text-xs text-muted-foreground">
        {option.tag}
      </span>
    )}
    <Check
      className={cn(
        "ml-auto shrink-0",
        option.content && "mt-0.5",
        checked ? "opacity-100" : "opacity-0",
      )}
    />
  </CommandItem>
);
