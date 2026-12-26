import { useDatasetForm } from "@/domains/dataset/hooks/use-dataset-form";
import { useTranslation } from "@/foundation/lib/i18n";
import { ResourceForm } from "@/foundation/scene/ResourceForm";

export const DatasetsCreate = () => {
  const { t } = useTranslation();
  const { form, fields } = useDatasetForm();
  return (
    <ResourceForm {...form} title={t("datasets.create")}>
      {fields}
    </ResourceForm>
  );
};
