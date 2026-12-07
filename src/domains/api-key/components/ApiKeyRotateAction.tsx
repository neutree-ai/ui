import { KeyRound } from "lucide-react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { RotateApiKeyDialog } from "@/domains/api-key/components/RotateApiKeyDialog";
import { useTranslation } from "@/foundation/lib/i18n";
import { RowAction, type RowActionProps } from "@/foundation/scene/Table";

type RotateContextValue = { openRotate: (apiKeyId: string) => void };

const RotateContext = createContext<RotateContextValue | null>(null);

/**
 * Mounts the regenerate-secret dialog outside the page menu, because the click
 * that opens the dialog also closes the menu. Wrap the show page with this.
 */
export function ApiKeyRotateProvider({ children }: { children: ReactNode }) {
  const [apiKeyId, setApiKeyId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <RotateContext.Provider
      value={{
        openRotate: (next) => {
          setApiKeyId(next);
          setOpen(true);
        },
      }}
    >
      {children}
      {apiKeyId && (
        <RotateApiKeyDialog
          apiKeyId={apiKeyId}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </RotateContext.Provider>
  );
}

/** Menu item that opens the dialog through `ApiKeyRotateProvider`. */
export const ApiKeyRotateAction = ({
  apiKeyId,
  disabled,
  ...props
}: RowActionProps & { apiKeyId: string }) => {
  const { t } = useTranslation();
  const context = useContext(RotateContext);
  return (
    <RowAction
      {...props}
      icon={<KeyRound size={16} />}
      title={t("api_keys.rotate.action")}
      disabled={disabled || !context}
      onClick={() => context?.openRotate(apiKeyId)}
    />
  );
};

ApiKeyRotateAction.displayName = "ApiKeyRotateAction";
