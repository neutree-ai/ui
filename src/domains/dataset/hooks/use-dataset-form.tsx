import { useList } from "@refinedev/core";
import { useForm } from "@refinedev/react-hook-form";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import {
  isValidWorkspace,
  useWorkspace,
} from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { FormCombobox } from "@/foundation/role/FormCombobox";
import { TimeRangePicker } from "@/foundation/role/TimeRangePicker";
import { RESOURCE_NAME_PATTERN } from "@/foundation/role/validate";
import WorkspaceField from "@/foundation/role/WorkspaceField";
import { translateApiErrorOr } from "@/foundation/scene/api-error-code";
import { isDuplicateNameError } from "@/foundation/scene/error-message";
import FormCardGrid from "@/foundation/scene/FormCardGrid";
import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";
import type { Metadata } from "@/foundation/types/basic-types";
import { DATASET_CREATE_ERRORS } from "../lib/dataset-errors";
import {
  type DatasetFormValues,
  emptyDatasetFormValues,
  isValidMaxRequests,
  toDatasetPayload,
} from "../lib/dataset-form";
import type { Dataset } from "../types";

/** The create form of a dataset built from an endpoint's access log. */
export const useDatasetForm = () => {
  const { t } = useTranslation();
  const { current } = useWorkspace();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm<Dataset>({
    mode: "all",
    defaultValues: emptyDatasetFormValues(
      current && isValidWorkspace(current) ? current : "",
    ),
    refineCoreProps: {
      errorNotification: false,
      onMutationError: (error) => {
        if (isDuplicateNameError(error)) {
          form.setError("metadata.name", {
            type: "server",
            message: t("datasets.errors.nameTaken"),
          });
          return;
        }
        setSubmitError(
          translateApiErrorOr(
            t,
            error,
            DATASET_CREATE_ERRORS,
            "datasets.errors.createFailed",
          ),
        );
      },
    },
    warnWhenUnsavedChanges: true,
  });

  const originalOnFinish = form.refineCore.onFinish;
  form.refineCore.onFinish = async (values) => {
    setSubmitError(null);
    return originalOnFinish(toDatasetPayload(values as DatasetFormValues));
  };

  const workspace = form.watch("metadata.workspace");
  const window = form.watch("window");
  const endpoints = useList<{ metadata: Metadata }>({
    resource: "endpoints",
    meta: { workspaced: true, workspace, select: "metadata" },
    pagination: { mode: "off" },
    queryOptions: { enabled: isValidWorkspace(workspace) },
  });

  return {
    form,
    fields: (
      <>
        {submitError && (
          <Alert variant="destructive">
            <AlertTitle>{t("datasets.errors.createFailed")}</AlertTitle>
            <AlertDescription>{submitError}</AlertDescription>
          </Alert>
        )}
        <Alert variant="info">
          <AlertTitle>{t("datasets.form.noteTitle")}</AlertTitle>
          <AlertDescription>{t("datasets.form.note")}</AlertDescription>
        </Alert>
        <FormCardGrid title={t("common.sections.basicInformation")}>
          <FormFieldGroup
            {...form}
            name="metadata.name"
            label={t("common.fields.name")}
            required
            className="sm:col-span-2"
            rules={{
              required: t("datasets.validation.nameRequired"),
              pattern: {
                value: RESOURCE_NAME_PATTERN,
                message: t("datasets.validation.namePattern"),
              },
            }}
          >
            <Input placeholder={t("datasets.form.namePlaceholder")} />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="metadata.workspace"
            label={t("common.fields.workspace")}
            required
            className="sm:col-span-2"
            rules={{
              validate: (value: string) =>
                isValidWorkspace(value) ||
                t("common.validation.workspaceRequired"),
              // An endpoint belongs to the workspace it was picked in.
              onChange: () => form.setValue("endpoint", ""),
            }}
          >
            <WorkspaceField />
          </FormFieldGroup>
        </FormCardGrid>
        <FormCardGrid title={t("datasets.sections.traffic")}>
          <FormFieldGroup
            {...form}
            name="endpoint"
            label={t("datasets.fields.endpoint")}
            description={t("datasets.form.endpointDescription")}
            required
            className="sm:col-span-2"
            rules={{ required: t("datasets.validation.endpointRequired") }}
          >
            <FormCombobox
              placeholder={t("datasets.form.endpointPlaceholder")}
              disabled={!isValidWorkspace(workspace)}
              allowUnselect={false}
              options={endpoints.data?.data.map(({ metadata }) => ({
                label: metadata.name,
                value: metadata.name,
              }))}
            />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="window"
            label={t("datasets.form.timeRange")}
            description={t("datasets.form.timeRangeDescription")}
            required
            className="sm:col-span-2"
          >
            <TimeRangePicker
              className="w-full"
              value={window}
              onChange={(next) =>
                form.setValue("window", next, { shouldDirty: true })
              }
            />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="max_requests"
            label={t("datasets.fields.maxRequests")}
            description={t("datasets.form.maxRequestsDescription")}
            required
            className="sm:col-span-2"
            rules={{
              validate: (value: number | string) =>
                isValidMaxRequests(value) ||
                t("datasets.validation.maxRequests"),
            }}
          >
            <Input type="number" step={1} />
          </FormFieldGroup>
        </FormCardGrid>
      </>
    ),
  };
};
