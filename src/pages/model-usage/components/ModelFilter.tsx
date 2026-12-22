import { useTranslation } from "@/foundation/lib/i18n";
import { SearchFilter } from "@/foundation/type/SearchFilter";

/** The model filter of the Model Usage and Cost pages. */
export const ModelFilter = ({
  value,
  onChange,
  models,
  "data-testid": testId,
}: {
  /** Selected model name; "" means all models. */
  value: string;
  onChange: (value: string) => void;
  /** Model names, in display order. */
  models: string[];
  "data-testid"?: string;
}) => {
  const { t } = useTranslation();
  return (
    <SearchFilter
      className="w-[220px]"
      data-testid={testId}
      label={t("model_usage.filters.model")}
      allLabel={t("model_usage.filters.allModels")}
      searchPlaceholder={t("model_usage.filters.modelSearch")}
      emptyLabel={t("model_usage.filters.modelEmpty")}
      options={models.map((name) => ({ value: name }))}
      value={value}
      onChange={onChange}
    />
  );
};
