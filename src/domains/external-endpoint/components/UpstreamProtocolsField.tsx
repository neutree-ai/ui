import { type ComponentPropsWithoutRef, forwardRef } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslation } from "@/foundation/lib/i18n";
import { protocolOptions } from "../lib/upstream-protocols";
import type { UpstreamProtocol } from "../types";

type Props = Pick<
  ComponentPropsWithoutRef<typeof SelectTrigger>,
  | "id"
  | "aria-describedby"
  | "aria-invalid"
  | "aria-label"
  | "onBlur"
  | "disabled"
> & {
  value?: UpstreamProtocol[] | null;
  onChange?: (value: UpstreamProtocol[]) => void;
};

const UpstreamProtocolsField = forwardRef<HTMLButtonElement, Props>(
  function UpstreamProtocolsField(
    { value, onChange, id, onBlur, disabled, ...aria },
    ref,
  ) {
    const { t } = useTranslation();
    const { options, selectedOption } = protocolOptions(value, t);
    return (
      <Select
        value={selectedOption.value}
        onValueChange={(next) => onChange?.([...options[Number(next)].ids])}
        disabled={disabled}
      >
        <SelectTrigger
          ref={ref}
          id={id}
          onBlur={onBlur}
          disabled={disabled}
          aria-label={aria["aria-label"]}
          aria-invalid={aria["aria-invalid"]}
          aria-describedby={aria["aria-describedby"]}
        >
          <SelectValue>{selectedOption.label}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              textValue={option.label}
            >
              <span className="flex flex-col">
                <span>{option.label}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {option.subtitle}
                </span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  },
);
export default UpstreamProtocolsField;
