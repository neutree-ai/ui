import { Button } from "@/components/ui/button";
import { CommandEmpty, CommandLoading } from "@/components/ui/command";
import { useTranslation } from "@/foundation/lib/i18n";
import type { useRegistryModelPages } from "@/foundation/model-reference/use-registry-model-pages";

type Props = {
  list: Pick<
    ReturnType<typeof useRegistryModelPages>,
    "models" | "isLoading" | "error" | "retry"
  >;
};

/** What a model picker says under its options: loading, why a page could not be
 * read, or that nothing matched. Nothing once every model is listed. */
export const RegistryModelListFooter = ({ list }: Props) => {
  const { t } = useTranslation();

  if (list.isLoading) {
    return (
      <CommandLoading className="px-2 py-1.5 text-muted-foreground">
        {t("components.ui.combobox.messages.fetching")}
      </CommandLoading>
    );
  }

  if (list.error) {
    return (
      <div className="flex items-center gap-2 px-2 py-1.5 text-sm text-muted-foreground">
        <span className="min-w-0 flex-1 break-words">{list.error.message}</span>
        <Button type="button" variant="outline" size="sm" onClick={list.retry}>
          {t("components.ui.combobox.retry")}
        </Button>
      </div>
    );
  }

  if (list.models.length === 0) {
    return (
      <CommandEmpty>
        {t("components.ui.combobox.messages.noResults")}
      </CommandEmpty>
    );
  }

  return null;
};
