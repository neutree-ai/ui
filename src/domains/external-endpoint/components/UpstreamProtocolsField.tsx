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

type Props = Omit<
  ComponentPropsWithoutRef<typeof SelectTrigger>,
  "value" | "onChange"
> & {
  value?: UpstreamProtocol[] | null;
  onChange?: (value: UpstreamProtocol[]) => void;
};

const UpstreamProtocolsField = forwardRef<HTMLButtonElement, Props>(
  function UpstreamProtocolsField({ value, onChange, ...triggerProps }, ref) {
    const { t } = useTranslation();
    const { options, selectedOption } = protocolOptions(value, t);
    return (
      <Select
        value={selectedOption.value}
        onValueChange={(next) => onChange?.([...options[Number(next)].ids])}
      >
        <SelectTrigger ref={ref} {...triggerProps}>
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
