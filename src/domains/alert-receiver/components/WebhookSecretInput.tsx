import { KeyRound } from "lucide-react";
import { type ComponentProps, forwardRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { generateWebhookSecret } from "@/domains/alert-receiver/lib/alert-receiver-form";
import { useTranslation } from "@/foundation/lib/i18n";

type Props = Omit<ComponentProps<typeof Input>, "onChange"> & {
  onChange?: (value: string) => void;
};

/**
 * The signing secret, shown as typed so a generated one can be copied into
 * the receiving side: it is masked once saved.
 */
export const WebhookSecretInput = forwardRef<HTMLInputElement, Props>(
  ({ onChange, value, ...props }, ref) => {
    const { t } = useTranslation();
    return (
      <div className="flex gap-2">
        <Input
          {...props}
          ref={ref}
          value={value ?? ""}
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
          onChange={(event) => onChange?.(event.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          disabled={props.disabled}
          onClick={() => onChange?.(generateWebhookSecret())}
          data-testid="alert-receiver-generate-secret"
        >
          <KeyRound />
          {t("alert_receivers.buttons.generateSecret")}
        </Button>
      </div>
    );
  },
);

WebhookSecretInput.displayName = "WebhookSecretInput";
