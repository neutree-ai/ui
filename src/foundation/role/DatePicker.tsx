import dayjs from "dayjs";
import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/foundation/lib/utils";

type DatePickerShortcut = {
  label: string;
  value: string;
};

/**
 * One YYYY-MM-DD day, chosen from a calendar. Callers can add domain-specific
 * shortcuts inside the popover without changing the shared trigger or calendar.
 */
export function DatePicker({
  id,
  value,
  onChange,
  min,
  disabled,
  invalid,
  describedBy,
  placeholder,
  shortcuts = [],
  className,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  placeholder: string;
  shortcuts?: readonly DatePickerShortcut[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = dayjs(value).isValid() ? dayjs(value).toDate() : undefined;

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            "h-8 w-full justify-start px-3 text-sm font-normal",
            !value && "text-muted-foreground",
            invalid && "border-destructive",
            className,
          )}
        >
          <CalendarDays className="size-4" />
          <span className="truncate">{value || placeholder}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        {shortcuts.length > 0 && (
          <div className="flex flex-wrap gap-1 border-b p-2">
            {shortcuts.map((shortcut) => (
              <Button
                key={`${shortcut.label}-${shortcut.value}`}
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => choose(shortcut.value)}
              >
                {shortcut.label}
              </Button>
            ))}
          </div>
        )}
        <Calendar
          mode="single"
          defaultMonth={selected}
          selected={selected}
          disabled={min ? { before: dayjs(min).toDate() } : undefined}
          onSelect={(day: Date | undefined) => {
            if (day) choose(dayjs(day).format("YYYY-MM-DD"));
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
