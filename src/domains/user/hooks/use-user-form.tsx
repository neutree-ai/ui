import { useTranslation } from "@refinedev/core";
import type { ReactElement } from "react";
import { Input } from "@/components/ui/input";
import type { UserProfile } from "@/domains/user/types";
import {
  profileEmail,
  profileIdentitySource,
} from "@/foundation/role/user-identity";
import { requiredText } from "@/foundation/role/validate";
import FormCardGrid from "@/foundation/scene/FormCardGrid";
import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";
import { useResourceForm } from "@/foundation/scene/use-resource-form";
import { EMPTY_VALUE } from "@/foundation/type/EmptyValue";

export const useUserForm = ({
  action,
  departmentField,
  teamsField,
  onCreated,
}: {
  action: "create" | "edit";
  /** Optional department picker for a new user, named `orgUnit`. */
  departmentField?: ReactElement;
  /** Optional Teams picker for a new user, named `teams`. */
  teamsField?: ReactElement;
  /**
   * Runs once the user exists; `orgUnit` is the picked department, if any,
   * and `teams` the picked Teams' names.
   */
  onCreated?: (user: {
    id: string;
    orgUnit: string;
    teams: string[];
  }) => unknown;
}) => {
  const isEdit = action === "edit";
  const { translate } = useTranslation();

  const form = useResourceForm<UserProfile>({
    mode: "all",
    defaultValues: isEdit
      ? {
          api_version: "v1",
          kind: "UserProfile",
          metadata: {
            name: "",
          },
          spec: {
            email: "",
          },
        }
      : {
          name: "",
          email: "",
          password: "",
          confirmPassword: "",
          orgUnit: "",
          teams: [],
        },
    refineCoreProps: {
      onMutationSuccess: (data, variables) => {
        if (isEdit) return;
        const { orgUnit, teams } = variables as unknown as {
          orgUnit?: string;
          teams?: string[];
        };
        return onCreated?.({
          id: String((data as { data: { id: string } }).data.id),
          orgUnit: orgUnit ?? "",
          teams: teams ?? [],
        });
      },
    },
    warnWhenUnsavedChanges: true,
  });

  // The email of a user from an identity source belongs to that source; the
  // database refuses to change it.
  const metadata = form.watch("metadata");
  const isExternal = isEdit && profileIdentitySource(metadata) !== "";
  // A placeholder email is shown as empty, but the form value keeps it: the
  // update sends the whole spec, and a missing or changed email is refused.
  const hidesEmail =
    isExternal && profileEmail({ metadata, spec: form.watch("spec") }) === "";

  const passwordField = isEdit
    ? null
    : form.register("password", {
        minLength: {
          value: 6,
          message: translate("user_profiles.validation.passwordMinLength"),
        },
      });

  const confirmPasswordField = isEdit
    ? null
    : form.register("confirmPassword", {
        required: {
          value: true,
          message: translate("pages.auth.errors.confirmPasswordRequired"),
        },
        validate: (value: string) =>
          value === form.getValues("password") ||
          translate("pages.auth.errors.confirmPasswordNotMatch"),
      });

  return {
    form,
    registerFields:
      passwordField && confirmPasswordField ? (
        <FormCardGrid>
          <FormFieldGroup
            {...form}
            name="name"
            label={translate("common.fields.name")}
            rules={{
              validate: requiredText(
                translate("common.validation.nameRequired"),
              ),
            }}
          >
            <Input
              placeholder={translate("user_profiles.placeholders.userName")}
            />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="email"
            label={translate("common.fields.email")}
          >
            <Input
              placeholder={translate("user_profiles.placeholders.userEmail")}
              type="email"
            />
          </FormFieldGroup>
          {departmentField ? (
            <FormFieldGroup
              {...form}
              name="orgUnit"
              label={translate("user_profiles.fields.department")}
            >
              {departmentField}
            </FormFieldGroup>
          ) : null}
          {teamsField ? (
            <FormFieldGroup
              {...form}
              name="teams"
              label={translate("user_profiles.fields.teams")}
            >
              {teamsField}
            </FormFieldGroup>
          ) : null}
          {/* Without a picker, or with one alone, the row is not left half full. */}
          {departmentField && teamsField ? null : departmentField ||
            teamsField ? (
            <div />
          ) : (
            <div className="col-span-2" />
          )}
          <FormFieldGroup
            {...form}
            label={translate("common.fields.password")}
            {...passwordField}
          >
            <Input type="password" />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            label={translate("user_profiles.fields.confirmPassword")}
            {...confirmPasswordField}
          >
            <Input type="password" />
          </FormFieldGroup>
        </FormCardGrid>
      ) : null,
    metadataFields: (
      <FormCardGrid title={translate("common.sections.basicInformation")}>
        <FormFieldGroup
          {...form}
          name="metadata.name"
          label={translate("common.fields.name")}
        >
          <Input
            placeholder={translate("user_profiles.placeholders.userName")}
            disabled={isEdit}
          />
        </FormFieldGroup>
      </FormCardGrid>
    ),
    specFields: (
      <FormCardGrid>
        <FormFieldGroup
          {...form}
          name="spec.email"
          label={translate("common.fields.email")}
          description={
            isExternal
              ? translate("user_profiles.hints.externalEmail")
              : undefined
          }
        >
          <Input
            type="email"
            disabled={isExternal}
            // empty-value-ok: a native input placeholder paints with the shared placeholder colour
            {...(hidesEmail ? { value: "", placeholder: EMPTY_VALUE } : {})}
          />
        </FormFieldGroup>
      </FormCardGrid>
    ),
  };
};
