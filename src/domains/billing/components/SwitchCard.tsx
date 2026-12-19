import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/foundation/lib/i18n";

/** A labelled on/off switch in a bordered card, with an optional warning. */
export const SwitchCard = ({
  id,
  label,
  description,
  checked,
  disabled,
  warning,
  onCheckedChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled: boolean;
  warning?: string;
  onCheckedChange: (checked: boolean) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-3 rounded-md border p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <Label htmlFor={id}>{label}</Label>
          {description && (
            <p className="text-xs text-muted-foreground">{description}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Switch
            id={id}
            checked={checked}
            disabled={disabled}
            onCheckedChange={onCheckedChange}
          />
          <span className="w-7 text-sm text-muted-foreground">
            {t(
              checked
                ? "billing_prices.metering.on"
                : "billing_prices.metering.off",
            )}
          </span>
        </div>
      </div>
      {warning && (
        <Alert variant="warning">
          <AlertDescription>{warning}</AlertDescription>
        </Alert>
      )}
    </div>
  );
};
