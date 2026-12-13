import { useAlertReceiverForm } from "@/domains/alert-receiver/hooks/use-alert-receiver-form";
import { useTranslation } from "@/foundation/lib/i18n";
import { ResourceForm } from "@/foundation/scene/ResourceForm";

export const AlertReceiversCreate = () => {
  const { t } = useTranslation();
  const { form, metadataFields, specFields } = useAlertReceiverForm({
    action: "create",
  });
  return (
    <ResourceForm {...form} title={t("alert_receivers.create.title")}>
      {metadataFields}
      {specFields}
    </ResourceForm>
  );
};
