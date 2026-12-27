import { Check, ChevronsUpDown } from "lucide-react";
import { type ElementRef, forwardRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { FormControl } from "@/components/ui/form";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { isScrolledToBottom } from "@/foundation/lib/stick-to-bottom";
import { cn } from "@/foundation/lib/utils";

/** How close to the end of the list, in pixels, counts as reaching it. */
const END_REACHED_DISTANCE = 48;

type ComboboxProps = {
  value?: string;
  onChange?: (value: string) => void;
  options: { label: string; value: string }[];
  placeholder?: string;
  shouldFilter?: boolean;
  onSearchChange?: (search: string) => void;
  loading?: React.ReactNode;
  /** Shown under the options: the state of a list that loads in pages. */
  footer?: React.ReactNode;
  /** Called while the list is scrolled at, or close to, its end. */
  onEndReached?: () => void;
  triggerClassName?: string;
  popoverClassName?: string;
  allowUnselect?: boolean;
  disabled?: boolean;
  asField?: boolean;
  /**
   * Make the popover modal. Needed inside a modal dialog, and only there.
   *
   * A dialog's overlay wraps the page in `react-remove-scroll`, which allows
   * wheel and touch events only inside its own node and the dialog content it
   * is handed as a shard. This popover's content is portalled to the body, so
   * it is neither, and its list cannot be scrolled. A modal popover brings its
   * own scroll lock, whose allowed node is the popover, so the list scrolls
   * again. Portalling into the dialog instead would break positioning: the
   * dialog content is transformed for centring, which makes it the containing
   * block for the fixed-position popover.
   */
  modal?: boolean;
};

export const Combobox = forwardRef<ElementRef<typeof Command>, ComboboxProps>(
  (
    {
      value,
      onChange,
      options,
      placeholder,
      allowUnselect = true,
      shouldFilter,
      loading,
      footer,
      onEndReached,
      onSearchChange,
      triggerClassName,
      popoverClassName,
      disabled,
      asField = true,
      modal = false,
    }: ComboboxProps,
    ref,
  ) => {
    const [open, setOpen] = useState(false);
    const { t } = useTranslation();
    const defaultPlaceholder =
      placeholder || t("components.ui.combobox.select");

    const trigger = (
      <Button
        type="button"
        variant="outline"
        // biome-ignore lint/a11y/useSemanticElements: follow shadcn-ui
        role="combobox"
        aria-expanded={open}
        disabled={disabled}
        className={cn(
          "w-full flex justify-between overflow-clip text-[var(--nt-text-neutral-primary)] hover:bg-[var(--nt-fill-neutral-white)] focus-visible:[box-shadow:var(--nt-outline-active-focus)] disabled:pointer-events-auto disabled:cursor-not-allowed disabled:border-[var(--nt-stroke-neutral-trans-3)] disabled:bg-[var(--nt-fill-neutral-trans-3)] disabled:text-[var(--nt-text-neutral-tertiary)] disabled:opacity-100 disabled:shadow-none disabled:hover:border-[var(--nt-stroke-neutral-trans-3)] disabled:hover:bg-[var(--nt-fill-neutral-trans-3)] disabled:[&_svg]:opacity-50",
          !value && "text-[var(--nt-text-neutral-quaternary)]",
          triggerClassName,
        )}
      >
        <span className="min-w-0 flex-1 truncate text-left">
          {value
            ? (options.find((item) => item.value === value)?.label ?? value)
            : defaultPlaceholder}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-[var(--nt-text-neutral-tertiary)]" />
      </Button>
    );

    return (
      <Popover
        modal={modal}
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          // Closing unmounts the popover content, so cmdk's input loses its
          // text. Drop the caller's search term with it — otherwise the next
          // open renders results still narrowed by a term the now-blank input
          // no longer shows.
          if (!next) {
            onSearchChange?.("");
          }
        }}
      >
        <PopoverTrigger disabled={disabled} asChild>
          {asField ? <FormControl>{trigger}</FormControl> : trigger}
        </PopoverTrigger>
        <PopoverContent className={cn("w-[400px] p-0", popoverClassName)}>
          <Command
            className="border border-[var(--nt-stroke-neutral-trans-2)] [box-shadow:var(--nt-effect-menu-shadow-default)]"
            ref={ref}
            shouldFilter={shouldFilter}
          >
            <CommandInput
              placeholder={defaultPlaceholder}
              className="h-9"
              onValueChange={onSearchChange}
            />
            <CommandList
              onScroll={({ currentTarget }) => {
                if (isScrolledToBottom(currentTarget, END_REACHED_DISTANCE)) {
                  onEndReached?.();
                }
              }}
            >
              {loading || (
                <CommandGroup>
                  {options.map((item) => (
                    <CommandItem
                      key={item.value}
                      value={item.value}
                      onSelect={(currentValue) => {
                        if (!allowUnselect && currentValue === value) {
                          return;
                        }
                        onChange?.(currentValue === value ? "" : currentValue);
                        setOpen(false);
                      }}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {item.label}
                      </span>
                      <Check
                        className={cn(
                          "ml-auto size-4 shrink-0",
                          value === item.value ? "opacity-100" : "opacity-0",
                        )}
                      />
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {footer}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    );
  },
);
