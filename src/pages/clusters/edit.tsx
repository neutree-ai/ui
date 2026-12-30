import { useClusterForm } from "@/domains/cluster/hooks/use-cluster-form";
import { useTranslation } from "@/foundation/lib/i18n";
import { FormSectionStack } from "@/foundation/scene/FormSectionStack";
import { ResourceForm } from "@/foundation/scene/ResourceForm";

export const ClustersEdit = () => {
  const { t } = useTranslation();
  const {
    form,
    submitBlocked,
    metadataFields,
    clusterConfigurationFields,
    providerFields,
    routerFields,
    acceleratorVirtualizationFields,
    modelCacheFields,
    authFields,
  } = useClusterForm({ action: "edit" });
  return (
    <ResourceForm
      {...form}
      title={t("clusters.edit")}
      submitBlocked={submitBlocked}
    >
      <FormSectionStack>
        {metadataFields}
        {clusterConfigurationFields}
        {providerFields}
        {authFields}
        {routerFields}
        {acceleratorVirtualizationFields}
        {modelCacheFields}
      </FormSectionStack>
    </ResourceForm>
  );
};
