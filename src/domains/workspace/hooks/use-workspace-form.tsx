import { useTranslation } from "@refinedev/core";
import { Input } from "@/components/ui/input";
import type { Workspace } from "@/domains/workspace/types";
import { requiredText } from "@/foundation/role/validate";
import FormCardGrid from "@/foundation/scene/FormCardGrid";
import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";
import { useResourceForm } from "@/foundation/scene/use-resource-form";

export const useWorkspaceForm = ({ action }: { action: "create" | "edit" }) => {
  const isEdit = action === "edit";
  const { translate } = useTranslation();

  const form = useResourceForm<Workspace>({
    mode: "all",
    defaultValues: {
      api_version: "v1",
      kind: "Workspace",
      metadata: {
        name: "",
      },
    },
    warnWhenUnsavedChanges: true,
  });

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
            placeholder={translate("workspaces.placeholders.workspaceName")}
            disabled={isEdit}
          />
        </FormFieldGroup>
      </FormCardGrid>
    ),
  };
};
