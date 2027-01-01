import { useTranslation } from "@refinedev/core";
import { Input } from "@/components/ui/input";
import PermissionsTreeField from "@/domains/role/components/PermissionsTreeField";
import type { Role } from "@/domains/role/types";
import { requiredText } from "@/foundation/role/validate";
import FormCardGrid from "@/foundation/scene/FormCardGrid";
import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";
import { useResourceForm } from "@/foundation/scene/use-resource-form";

export const useRoleForm = ({ action }: { action: "create" | "edit" }) => {
  const { translate } = useTranslation();
  const form = useResourceForm<Role>({
    mode: "all",
    defaultValues: {
      api_version: "v1",
      kind: "Role",
      metadata: {
        name: "",
      },
      spec: {
        preset_key: null,
        permissions: [],
      },
    },
    refineCoreProps: {},
    warnWhenUnsavedChanges: true,
  });

  const isEdit = action === "edit";

  return {
    form,
    metadataFields: (
      <FormCardGrid title={translate("common.sections.basicInformation")}>
        <FormFieldGroup
          {...form}
          name="metadata.name"
          label={translate("common.fields.name")}
          rules={{
            validate: requiredText(translate("common.validation.nameRequired")),
          }}
        >
          <Input
            placeholder={translate("roles.placeholders.roleName")}
            disabled={isEdit}
          />
        </FormFieldGroup>
      </FormCardGrid>
    ),
    specFields: (
      <FormCardGrid title={translate("common.fields.permissions")}>
        <FormFieldGroup
          {...form}
          name="spec.permissions"
          className="col-span-4"
        >
          <PermissionsTreeField />
        </FormFieldGroup>
      </FormCardGrid>
    ),
  };
};
