import { ShowButton } from "@/foundation/scene/ShowButton";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { ApiKeyLabel } from "./ApiKeyLabel";
import { useNamedApiKeys } from "./use-named-api-keys";

/**
 * A link to an API key named by its id; plain text when the caller sees only
 * its name. A key without a visible name, or one outside a workspace, shows its
 * id, or the empty value with `idWhenMissing` off, as the access log's table does.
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
  const keys = useNamedApiKeys(workspace ?? undefined);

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

  const label = (
    <ApiKeyLabel
      name={name}
      displayName={apiKey.metadata?.display_name}
      description={apiKey.spec?.description}
      variant={variant}
    />
  );
  if (!apiKey.readable) return label;

  return (
    <ShowButton
      resource="api_keys"
      recordItemId={name}
      meta={{ workspace }}
      variant="link"
      className="!h-auto !min-h-0 max-w-full items-start !p-0 font-normal"
    >
      {label}
    </ShowButton>
  );
};
