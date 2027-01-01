// biome-ignore lint/style/noRestrictedImports: the form does not edit a record Refine loads.
import { useForm } from "@refinedev/react-hook-form";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { fetchAITraceFilterOptions } from "@/foundation/ai-traces/ai-traces";
import { EndpointTypeFilter } from "@/foundation/ai-traces/EndpointTypeFilter";
import {
  ENDPOINT_TYPES,
  endpointNameOptions,
} from "@/foundation/ai-traces/endpoint-type";
import { ApiKeyFilter } from "@/foundation/api-key-reference/ApiKeyFilter";
import { useNamedApiKeys } from "@/foundation/api-key-reference/use-named-api-keys";
import {
  isValidWorkspace,
  useWorkspace,
} from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { TimeRangePicker } from "@/foundation/role/TimeRangePicker";
import { RESOURCE_NAME_PATTERN } from "@/foundation/role/validate";
import WorkspaceField from "@/foundation/role/WorkspaceField";
import { translateApiErrorOr } from "@/foundation/scene/api-error-code";
import { isDuplicateNameError } from "@/foundation/scene/error-message";
import FormCardGrid from "@/foundation/scene/FormCardGrid";
import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";
import { SearchFilter } from "@/foundation/type/SearchFilter";
import { DATASET_CREATE_ERRORS } from "../lib/dataset-errors";
import {
  type DatasetFormValues,
  emptyDatasetFormValues,
  isValidMaxRequests,
  type NameFilters,
  toDatasetPayload,
  unlistedNames,
  WORKSPACE_FILTERS,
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
  const endpointType = form.watch("endpoint_type");
  const apiKeyId = form.watch("api_key_id");
  const scoped = isValidWorkspace(workspace);
  const keys = useNamedApiKeys(scoped ? workspace : undefined);

  // The access log's own suggestions: the names found in the traces of
  // the window and the chosen key, and the keys found in the window.
  const optionArgs = {
    workspace,
    start: window.start,
    end: window.end,
    endpoint_type: endpointType || undefined,
    api_key_id: apiKeyId || undefined,
  };
  const {
    data: options,
    isSuccess,
    isFetching,
  } = useQuery({
    queryKey: ["ai-trace-filter-options", optionArgs],
    queryFn: ({ signal }) => fetchAITraceFilterOptions(optionArgs, signal),
    enabled: scoped,
    retry: false,
    // On by default in Refine's client; it would offer the previous key's names.
    keepPreviousData: false,
  });
  const truncatedNotice = t("ai_traces.filters.optionsTruncated");

  // Whether the type came with a picked endpoint; such a type goes with it.
  const typeFromEndpoint = useRef(false);
  const clearEndpoint = useCallback(() => {
    form.setValue("endpoint", "");
    if (typeFromEndpoint.current) form.setValue("endpoint_type", "");
    typeFromEndpoint.current = false;
  }, [form]);

  // The names picked when the key or the time range changed, until the options
  // of the new choice arrive. A name picked after the change is left alone.
  const namesToCheck = useRef<NameFilters | null>(null);
  const checkNames = () => {
    const [endpoint, model] = form.getValues(["endpoint", "model"]);
    namesToCheck.current = { endpoint, model };
  };
  useEffect(() => {
    if (!namesToCheck.current || !options || !isSuccess || isFetching) return;
    const [endpoint, model] = form.getValues(["endpoint", "model"]);
    const before = namesToCheck.current;
    const gone = unlistedNames(before, { endpoint, model }, options);
    if (gone.includes("endpoint") && typeFromEndpoint.current) {
      // These options lack the models of the other type, so the model is
      // checked against the options of all types, which load next.
      clearEndpoint();
      namesToCheck.current = { ...before, endpoint: "" };
      return;
    }
    namesToCheck.current = null;
    for (const name of gone) form.setValue(name, "");
  }, [options, isSuccess, isFetching, form, clearEndpoint]);

  // Endpoint names are unique only within a type, and the API reads a name
  // without a type as an endpoint. So a picked name always sets the type.
  const setTypeOfEndpoint = (name: string) => {
    if (!name) return clearEndpoint();
    if (form.getValues("endpoint_type")) return;
    const picked = options?.endpoints?.find((option) => option.name === name);
    form.setValue("endpoint_type", picked?.type ?? ENDPOINT_TYPES[0]);
    typeFromEndpoint.current = true;
  };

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
              // These filters name things of the workspace they were picked in.
              onChange: () => {
                clearEndpoint();
                for (const name of WORKSPACE_FILTERS) form.setValue(name, "");
              },
            }}
          >
            <WorkspaceField />
          </FormFieldGroup>
        </FormCardGrid>
        <FormCardGrid title={t("datasets.sections.traffic")}>
          <FormFieldGroup
            {...form}
            name="window"
            label={t("datasets.form.timeRange")}
            required
            className="sm:col-span-2"
          >
            <TimeRangePicker
              className="w-full"
              value={window}
              onChange={(next) => {
                checkNames();
                form.setValue("window", next, { shouldDirty: true });
              }}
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
          <FormFieldGroup
            {...form}
            name="api_key_id"
            className="sm:col-span-2"
            label={t("ai_traces.filters.apiKey")}
            rules={{ onChange: checkNames }}
          >
            <ApiKeyFilter
              className="w-full"
              apiKeys={keys}
              found={options}
              disabled={!scoped}
            />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="endpoint_type"
            className="sm:col-span-2"
            label={t("ai_traces.filters.endpointType")}
            rules={{
              onChange: () => {
                typeFromEndpoint.current = false;
                clearEndpoint();
              },
            }}
          >
            <EndpointTypeFilter className="w-full" />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="endpoint"
            className="sm:col-span-2"
            label={t("ai_traces.filters.endpoint")}
            rules={{
              onChange: (event: { target: { value: string } }) =>
                setTypeOfEndpoint(event.target.value),
            }}
          >
            <SearchFilter
              allowTyped
              className="w-full"
              label={t("ai_traces.filters.endpoint")}
              allLabel={t("ai_traces.filters.allEndpoints")}
              searchPlaceholder={t("ai_traces.filters.endpointSearch")}
              disabled={!scoped}
              options={endpointNameOptions(options?.endpoints, t)}
              notice={
                options?.endpoints_truncated ? truncatedNotice : undefined
              }
            />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="model"
            className="sm:col-span-2"
            label={t("ai_traces.filters.model")}
          >
            <SearchFilter
              allowTyped
              className="w-full"
              label={t("ai_traces.filters.model")}
              allLabel={t("ai_traces.filters.allModels")}
              searchPlaceholder={t("ai_traces.filters.modelSearch")}
              disabled={!scoped}
              options={(options?.models ?? []).map((value) => ({ value }))}
              notice={options?.models_truncated ? truncatedNotice : undefined}
            />
          </FormFieldGroup>
        </FormCardGrid>
      </>
    ),
  };
};
