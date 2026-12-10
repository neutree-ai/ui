import { Check, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useCopyToClipboard } from "@/foundation/hooks/use-copy-to-clipboard";

/** A key's one-time secret with a copy button. */
export function ApiKeySecret({ secret }: { secret: string | null }) {
  const { t } = useTranslation();
  const { copy, copied } = useCopyToClipboard();

  return (
    <div className="relative">
      <div className="p-3 bg-muted rounded-md border min-h-[60px] flex items-center">
        <code className="text-sm break-all font-mono leading-relaxed">
          {secret}
        </code>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="absolute top-2 right-2"
        onClick={() => {
          if (secret)
            copy(secret, {
              successMessage: t("components.apiKey.copySuccess"),
              successDescription: t("components.apiKey.copySuccessDescription"),
              errorMessage: t("components.apiKey.errors.copyFailed"),
            });
        }}
      >
        {copied ? (
          <>
            <Check className="h-4 w-4 mr-1" />
            {t("api_keys.buttons.copied")}
          </>
        ) : (
          <>
            <Copy className="h-4 w-4 mr-1" />
            {t("api_keys.buttons.copy")}
          </>
        )}
      </Button>
    </div>
  );
}
