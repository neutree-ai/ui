import { ShowButton } from "@/foundation/scene/ShowButton";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { ApiKeyLabel } from "./ApiKeyLabel";
import { useApiKeys } from "./use-api-keys";

/**
 * A link to an API key named by its id. A key that no longer exists, or one
 * outside a workspace, shows its id, or the empty value with `idWhenMissing`
 * off, as the access log's table does.
 */
export const ApiKeyLink = ({
  id,
  workspace,
  variant,
  idWhenMissing = true,
}: {
  id?: string | null;
  workspace?: string | null;
  variant?: "stacked" | "inline";
  idWhenMissing?: boolean;
}) => {
  const keys = useApiKeys(workspace ?? undefined);

  if (!id) return <EmptyValue />;
  // The detail route takes the technical name, not the id.
  const apiKey = keys.find((key) => key.id === id);
  const name = apiKey?.metadata?.name;
  if (!workspace || !name)
    return idWhenMissing ? (
      <span className="font-mono text-xs">{id}</span>
    ) : (
      <EmptyValue />
    );

  return (
    <ShowButton
      resource="api_keys"
      recordItemId={name}
      meta={{ workspace }}
      variant="link"
      className="!h-auto !min-h-0 max-w-full items-start !p-0 font-normal"
    >
      <ApiKeyLabel
        name={name}
        displayName={apiKey.metadata?.display_name}
        description={apiKey.spec?.description}
        variant={variant}
      />
    </ShowButton>
  );
};
