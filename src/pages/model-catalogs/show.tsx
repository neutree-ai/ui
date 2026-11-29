import { useShow } from "@refinedev/core";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import DeploymentConfigCard from "@/domains/endpoint/components/DeploymentConfigCard";
import { EndpointAdvancedParameters } from "@/domains/endpoint/components/EndpointAdvancedParameters";
import EndpointEngine from "@/domains/endpoint/components/EndpointEngine";
import EndpointModel from "@/domains/endpoint/components/EndpointModel";
import ModelTask from "@/domains/endpoint/components/ModelTask";
import ResourcesCard from "@/domains/endpoint/components/ResourcesCard";
import { modelCatalogEngineParameters } from "@/domains/model-catalog/lib/advanced-parameters";
import { servingProfileFields } from "@/domains/model-catalog/lib/detail-fields";
import { modelCatalogShowView } from "@/domains/model-catalog/lib/model-catalog-display-show";
import { modelCatalogPhases } from "@/domains/model-catalog/lib/phases";
import type { ModelCatalog } from "@/domains/model-catalog/types";
import { Loader } from "@/foundation/components/Loader";
import { useTranslation } from "@/foundation/lib/i18n";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import { DetailFields } from "@/foundation/scene/DetailFields";
import { MetadataTimestampMeta } from "@/foundation/scene/MetadataTimestampMeta";
import { ShowPage } from "@/foundation/scene/ShowPage";
import { EmptyValue } from "@/foundation/type/EmptyValue";
import { FeaturesList } from "./components/FeaturesList";
import { EnvCard, KeyConfigCard } from "./components/KeyConfigCard";
import { VariantTable } from "./components/VariantTable";

export const ModelCatalogsShow = () => {
  const { t } = useTranslation();
  const {
    query: { data, isLoading },
  } = useShow<ModelCatalog>({});
  const record = data?.data;
  const [selectedVariant, setSelectedVariant] = useState<string>("");

  if (isLoading) {
    return <Loader className="h-4 text-primary" />;
  }

  if (!record) {
    return <div>{t("pages.error.notFound")}</div>;
  }

  const view = modelCatalogShowView(record, selectedVariant);
  const advancedEngineParameters = modelCatalogEngineParameters(record.spec);
  const profile = { catalog: record, model: view.model };
  const fields = servingProfileFields(profile, {
    engine: ({ catalog }) => (
      <EndpointEngine spec={catalog.spec} metadata={catalog.metadata} />
    ),
    model: ({ model }) =>
      model ? <EndpointModel model={model} /> : <EmptyValue />,
    task: ({ model }) => <ModelTask task={model?.task} />,
  });

  return (
    <ShowPage record={record} showCurrentBreadcrumb={false}>
      <ShowPage.ObjectHeader
        title={record.metadata.name}
        status={
          <PhaseStatus status={record.status} phases={modelCatalogPhases} />
        }
        description={
          <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
            <DetailFields inline fields={fields.header} record={profile} />
            <MetadataTimestampMeta metadata={record.metadata} />
          </span>
        }
      />
      <div className="mt-4 space-y-3 overflow-auto">
        {view.verifiedHardware.length > 0 && (
          <ShowPage.Section
            title={t(
              "model_catalogs.recipe.verifiedHardware",
              "Verified hardware",
            )}
          >
            <div className="flex flex-wrap gap-1.5">
              {view.verifiedHardware.map((hw) => (
                <Badge
                  key={hw}
                  variant="outline"
                  className="border-green-600/40 text-green-700 dark:text-green-400"
                >
                  ✓ {hw}
                </Badge>
              ))}
            </div>
          </ShowPage.Section>
        )}

        <Card>
          <CardHeader>
            <CardTitle>
              {t("model_catalogs.recipe.servingProfile", "Serving Profile")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {view.variants && (
              <VariantTable
                variants={view.variants}
                selectedVariant={view.activeVariantKey}
                onSelect={setSelectedVariant}
              />
            )}
            <DetailFields fields={fields.profile} record={profile} />
            {view.isRecipe ? (
              <ResourcesCard
                resources={view.resources}
                titleTranslationKey="common.fields.resources"
                framed={false}
              />
            ) : null}
          </CardContent>
        </Card>

        {!view.isRecipe && (
          <ResourcesCard
            resources={view.resources}
            titleTranslationKey="common.fields.resources"
          />
        )}

        <KeyConfigCard variables={view.variables} />
        <EnvCard env={view.env} />
        {view.isRecipe && <FeaturesList features={view.features} />}

        <DeploymentConfigCard
          replicas={record.spec.replicas}
          deploymentOptions={record.spec.deployment_options}
        />

        <EndpointAdvancedParameters
          engineParameters={advancedEngineParameters}
          environmentVariables={null}
        />
      </div>
    </ShowPage>
  );
};
