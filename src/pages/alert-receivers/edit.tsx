import { useAlertReceiverForm } from "@/domains/alert-receiver/hooks/use-alert-receiver-form";
import { ResourceForm } from "@/foundation/scene/ResourceForm";

export const AlertReceiversEdit = () => {
  const { form, metadataFields, specFields } = useAlertReceiverForm({
    action: "edit",
  });

  return (
    <ResourceForm {...form}>
      {metadataFields}
      {specFields}
    </ResourceForm>
  );
};
