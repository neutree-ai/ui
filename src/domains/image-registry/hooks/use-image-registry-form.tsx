import { Input } from "@/components/ui/input";
import { transformImageRegistryValues } from "@/domains/image-registry/lib/transform-image-registry-values";
import type { ImageRegistry } from "@/domains/image-registry/types";
import {
  isValidWorkspace,
  useWorkspace,
} from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import WorkspaceField from "@/foundation/role/WorkspaceField";
import FormCardGrid from "@/foundation/scene/FormCardGrid";
import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";
import { useResourceForm } from "@/foundation/scene/use-resource-form";

export const useImageRegistryForm = ({
  action,
}: {
  action: "create" | "edit";
}) => {
  const { t } = useTranslation();
  const { current: currentWorkspace } = useWorkspace();
  const form = useResourceForm<ImageRegistry>({
    mode: "all",
    defaultValues: {
      api_version: "v1",
      kind: "ImageRegistry",
      metadata: {
        name: "",
        workspace: isValidWorkspace(currentWorkspace) ? currentWorkspace : "",
      },
      spec: {
        url: "",
        repository: "",
        authconfig: {
          username: "",
          password: "",
        },
      },
    },
    refineCoreProps: {},
    warnWhenUnsavedChanges: true,
  });

  const isEdit = action === "edit";

  const originalOnFinish = form.refineCore.onFinish;
  form.refineCore.onFinish = async (values) => {
    const transformedValues = transformImageRegistryValues(
      values as ImageRegistry,
      isEdit,
      form.formState.touchedFields,
    );

    return originalOnFinish(transformedValues);
  };

  return {
    form,
    metadataFields: (
      <FormCardGrid title={t("common.sections.basicInformation")}>
        <FormFieldGroup
          {...form}
          label={t("common.fields.name")}
          required
          {...form.register("metadata.name", {
            required: {
              value: true,
              message: t("image_registries.validation.nameRequired"),
            },
          })}
        >
          <Input
            placeholder={t("image_registries.placeholders.registryName")}
            disabled={isEdit}
          />
        </FormFieldGroup>
        <FormFieldGroup
          {...form}
          name="metadata.workspace"
          label={t("common.fields.workspace")}
          required
          rules={{
            required: t("common.validation.workspaceRequired"),
            validate: (value: string) =>
              isValidWorkspace(value) ||
              t("common.validation.workspaceRequired"),
          }}
        >
          <WorkspaceField disabled={isEdit} />
        </FormFieldGroup>
      </FormCardGrid>
    ),
    specFields: (
      <>
        <FormCardGrid title={t("common.fields.imageRegistry")}>
          <FormFieldGroup
            {...form}
            name="spec.url"
            label={t("image_registries.fields.url")}
            required
            rules={{
              required: t("image_registries.validation.urlRequired"),
            }}
          >
            <Input placeholder={t("image_registries.placeholders.dockerUrl")} />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="spec.repository"
            label={t("image_registries.fields.repository")}
          >
            <Input />
          </FormFieldGroup>
        </FormCardGrid>
        <FormCardGrid title={t("image_registries.fields.authentication")}>
          <FormFieldGroup
            {...form}
            name="spec.authconfig.username"
            label={t("image_registries.fields.username")}
            description={
              isEdit ? t("common.messages.leaveEmptyToKeepValue") : undefined
            }
          >
            <Input />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="spec.authconfig.password"
            label={t("image_registries.fields.password")}
            description={
              isEdit ? t("common.messages.leaveEmptyToKeepValue") : undefined
            }
          >
            <Input type="password" />
          </FormFieldGroup>
        </FormCardGrid>
      </>
    ),
  };
};
