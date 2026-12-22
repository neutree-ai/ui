import { forwardRef } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";

/** The `endpoint_type` values the access log records. */
const ENDPOINT_TYPES = ["endpoint", "external-endpoint"] as const;

type Props = {
  /** "" means all types. */
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  className?: string;
};

/** Endpoint type filter of the access log. */
export const EndpointTypeFilter = forwardRef<HTMLButtonElement, Props>(
  ({ value = "", onChange, disabled, className, ...triggerProps }, ref) => {
    const { t } = useTranslation();
    return (
      <Select
        value={value || "all"}
        disabled={disabled}
        onValueChange={(next) => onChange?.(next === "all" ? "" : next)}
      >
        <SelectTrigger
          {...triggerProps}
          ref={ref}
          className={cn("w-[180px]", className)}
        >
          <SelectValue placeholder={t("ai_traces.filters.endpointType")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("ai_traces.filters.allTypes")}</SelectItem>
          {ENDPOINT_TYPES.map((type) => (
            <SelectItem key={type} value={type}>
              {type}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  },
);
