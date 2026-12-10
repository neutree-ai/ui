import dayjs from "dayjs";
import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { addDays, isValidDate } from "@/domains/billing/lib/billing-date";
import { useTranslation } from "@/foundation/lib/i18n";

/**
 * A YYYY-MM-DD text box with Today / Tomorrow and a calendar. Typing is the
 * main path: native date inputs differ per browser and are slow to edit.
 * Days before `min` cannot be picked in the calendar; a typed one is left to
 * the form's validation.
 */
export const DateTextField = ({
  id,
  value,
  today,
  min,
  invalid,
  describedBy,
  onChange,
}: {
  id: string;
  value: string;
  today: string;
  min?: string;
  invalid?: boolean;
  describedBy?: string;
  onChange: (value: string) => void;
}) => {
  const { t } = useTranslation();
  const [calendarOpen, setCalendarOpen] = useState(false);
  const picked = isValidDate(value.trim()) ? value.trim() : today;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        id={id}
        value={value}
        inputMode="numeric"
        maxLength={10}
        placeholder={t("billing_prices.date.placeholder")}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="w-36"
        onChange={(event) => onChange(event.target.value)}
        onBlur={(event) => onChange(event.target.value.trim())}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange(today)}
      >
        {t("billing_prices.date.today")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange(addDays(today, 1))}
      >
        {t("billing_prices.date.tomorrow")}
      </Button>
      <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={t("billing_prices.date.calendar")}
          >
            <CalendarDays className="size-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            defaultMonth={dayjs(picked).toDate()}
            selected={dayjs(picked).toDate()}
            disabled={min ? { before: dayjs(min).toDate() } : undefined}
            onSelect={(day: Date | undefined) => {
              if (!day) return;
              onChange(dayjs(day).format("YYYY-MM-DD"));
              setCalendarOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
};
