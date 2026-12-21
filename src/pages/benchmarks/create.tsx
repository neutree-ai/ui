import { useBenchmarkForm } from "@/domains/benchmark/hooks/use-benchmark-form";
import { useTranslation } from "@/foundation/lib/i18n";
import { ResourceForm } from "@/foundation/scene/ResourceForm";

export const BenchmarksCreate = () => {
  const { t } = useTranslation();
  const { form, fields } = useBenchmarkForm();
  return (
    <ResourceForm
      {...form}
      title={t("benchmarks.create")}
      submitLabel={t("benchmarks.form.submit")}
    >
      {fields}
    </ResourceForm>
  );
};
