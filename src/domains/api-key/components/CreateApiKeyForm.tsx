import { useCustomMutation, useInvalidate } from "@refinedev/core";
// biome-ignore lint/style/noRestrictedImports: the form does not edit a record Refine loads.
import { useForm } from "@refinedev/react-hook-form";
import { useEffect, useRef, useState } from "react";
import type { FieldValues } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiKeyPolicyFields } from "@/domains/api-key/components/ApiKeyPolicyFields";
import { ApiKeySecret } from "@/domains/api-key/components/ApiKeySecret";
import { CreatedKeySummary } from "@/domains/api-key/components/CreatedKeySummary";
import { ProjectPicker } from "@/domains/api-key/components/ProjectPicker";
import { useApiKeyProjects } from "@/domains/api-key/hooks/use-api-key-projects";
import {
  type ApiKeyPolicyFormValues,
  apiKeyPolicyDefaults,
  buildApiKeyLimits,
} from "@/domains/api-key/lib/api-key-policy-form";
import { serviceAccountKeyErrorMessage } from "@/domains/api-key/lib/create-api-key-error";
import {
  createdKeySecret,
  createdKeySummary,
} from "@/domains/api-key/lib/created-key-summary";
import type { ApiKey } from "@/domains/api-key/types";
import {
  ALL_WORKSPACES,
  isValidWorkspace,
  useWorkspace,
  useWorkspaceOptions,
} from "@/foundation/hooks/use-workspace";
import { FormCombobox } from "@/foundation/role/FormCombobox";
import { requiredText } from "@/foundation/role/validate";
import { getErrorMessage } from "@/foundation/scene/error-message";
import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";
import { useFormEnterSubmitGuard } from "@/foundation/scene/use-form-enter-submit-guard";

type FormValues = {
  name: string;
  workspace: string;
  project_id: string;
  description: string;
} & ApiKeyPolicyFormValues;

export const CreateApiKeyForm = ({
  onClose,
  initialWorkspace = "",
  initialProjectId = "",
  serviceAccountId,
  onCreated,
}: {
  onClose?: () => void;
  initialWorkspace?: string;
  initialProjectId?: string;
  /** Creates a key of this application, which has no project. */
  serviceAccountId?: string;
  onCreated?: () => void | Promise<void>;
}) => {
  const { t } = useTranslation();
  const form = useForm<FormValues>({
    mode: "all",
    defaultValues: {
      name: "",
      workspace: initialWorkspace,
      project_id: initialProjectId,
      description: "",
      ...apiKeyPolicyDefaults(),
    },
  });
  const selectedWorkspace = form.watch("workspace");
  const previousWorkspace = useRef("");

  useEffect(() => {
    if (
      previousWorkspace.current &&
      previousWorkspace.current !== selectedWorkspace
    ) {
      form.setValue("project_id", "", { shouldValidate: true });
    }
    previousWorkspace.current = selectedWorkspace;
  }, [form, selectedWorkspace]);
  // Shares the pickers' query so this form isn't stuck on refine's default
  // first page of 10 workspaces either (NEU-505). FormCombobox filters what it
  // is given locally, so the page size is the reach here.
  const { workspaces, isLoading: isLoadingWorkspaces } = useWorkspaceOptions();
  // A Team admin may hold no workspace:read; the current workspace, or the
  // default one, is then the one choice.
  const { current: currentWorkspace } = useWorkspace();
  const workspaceNames = workspaces.length
    ? workspaces.map((workspace) => workspace.metadata.name)
    : serviceAccountId !== undefined
      ? [
          currentWorkspace && currentWorkspace !== ALL_WORKSPACES
            ? currentWorkspace
            : "default",
        ]
      : [];
  const [apiKey, setApiKey] = useState<ApiKey | null>(null);
  // The picker's own query: a Project it just created is already in it. An
  // application's key has no Project, so it reads none.
  const { data: projects } = useApiKeyProjects(
    serviceAccountId === undefined ? selectedWorkspace : undefined,
  );
  const [submitError, setSubmitError] = useState("");
  const onKeyDown = useFormEnterSubmitGuard();

  const { mutateAsync } = useCustomMutation();
  const invalidate = useInvalidate();

  const onSubmit = async (formValue: FieldValues) => {
    // Create with limits in one atomic call — quota + access live on the key's
    // spec.limits, so create_api_key takes the whole limits object.
    setSubmitError("");
    try {
      const limits = buildApiKeyLimits(formValue as ApiKeyPolicyFormValues);
      const { url, values } =
        serviceAccountId === undefined
          ? {
              url: "/rpc/create_api_key",
              values: {
                p_workspace: formValue.workspace,
                p_name: null,
                p_display_name: formValue.name,
                p_project_id: formValue.project_id || null,
                p_description: formValue.description,
                p_quota: 0,
                p_limits: limits,
              },
            }
          : {
              url: "/rpc/create_service_account_api_key",
              values: {
                p_service_account_id: serviceAccountId,
                p_workspace: formValue.workspace,
                p_display_name: formValue.name,
                p_description: formValue.description,
                p_limits: limits,
              },
            };
      const { data } = await mutateAsync({
        url,
        method: "post",
        values,
        successNotification: false,
        errorNotification: false,
      });
      await invalidate({
        resource: "api_keys",
        invalidates: ["list"],
      });
      await onCreated?.();
      setApiKey(data as ApiKey);
    } catch (cause) {
      setSubmitError(
        serviceAccountId === undefined
          ? getErrorMessage(cause, t("api_keys.messages.createFailed"))
          : serviceAccountKeyErrorMessage(
              t,
              cause,
              t("api_keys.messages.createFailed"),
            ),
      );
    }
  };

  if (apiKey) {
    return (
      <div className="space-y-4">
        <Alert variant="success">
          <AlertDescription>
            {t("api_keys.messages.createSuccess")}
          </AlertDescription>
        </Alert>

        <ApiKeySecret secret={createdKeySecret(apiKey)} />

        <CreatedKeySummary
          summary={createdKeySummary(apiKey, {
            projects,
            hasProject: serviceAccountId === undefined,
          })}
        />

        <DialogFooter>
          <Button onClick={onClose} className="w-full">
            {t("buttons.close")}
          </Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        onKeyDown={onKeyDown}
        className="space-y-2"
      >
        <FormFieldGroup
          {...form}
          name="workspace"
          label={t("common.fields.workspace")}
          rules={{
            validate: (value) =>
              isValidWorkspace(value) ||
              t("common.validation.workspaceRequired"),
          }}
        >
          <FormCombobox
            placeholder={t("api_keys.placeholders.selectWorkspace")}
            disabled={Boolean(initialWorkspace) || isLoadingWorkspaces}
            options={workspaceNames.map((name) => ({
              label: name,
              value: name,
            }))}
          />
        </FormFieldGroup>
        {serviceAccountId === undefined && (
          <FormFieldGroup
            {...form}
            name="project_id"
            label={t("api_keys.fields.group")}
          >
            <ProjectPicker
              workspace={selectedWorkspace}
              value={form.watch("project_id")}
              onChange={(id) => {
                form.setValue("project_id", id, { shouldValidate: true });
              }}
            />
          </FormFieldGroup>
        )}
        <FormFieldGroup
          {...form}
          name="name"
          label={t("common.fields.name")}
          rules={{
            maxLength: {
              value: 63,
              message: t("api_keys.messages.nameTooLong"),
            },
            validate: requiredText(t("api_keys.messages.nameRequired")),
          }}
        >
          <Input />
        </FormFieldGroup>
        <FormFieldGroup
          {...form}
          name="description"
          label={t("api_keys.fields.description")}
        >
          <Textarea />
        </FormFieldGroup>

        <div className="pt-1 text-sm font-medium">
          {t("api_keys.limits.sectionTitle")}
        </div>
        <ApiKeyPolicyFields
          form={form}
          workspace={selectedWorkspace}
          serviceAccountId={serviceAccountId}
        />

        {submitError && (
          <p className="text-sm text-destructive">{submitError}</p>
        )}

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("buttons.cancel")}
          </Button>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {t("api_keys.buttons.create")}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
