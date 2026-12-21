import { useNavigation } from "@refinedev/core";
import { useForm } from "@refinedev/react-hook-form";
import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import {
  isValidWorkspace,
  useWorkspace,
} from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { FormCombobox } from "@/foundation/role/FormCombobox";
import { RESOURCE_NAME_PATTERN } from "@/foundation/role/validate";
import WorkspaceField from "@/foundation/role/WorkspaceField";
import { Disclosure } from "@/foundation/scene/Disclosure";
import { isDuplicateNameError } from "@/foundation/scene/error-message";
import FormCardGrid from "@/foundation/scene/FormCardGrid";
import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";
import { CreateFailure } from "../components/CreateFailure";
import { ConcurrencyInputs, RequestInputs } from "../components/LevelsField";
import { hasOwnText } from "../lib/benchmark-errors";
import {
  type BenchmarkFormValues,
  datasetOptions,
  defaultDataset,
  emptyBenchmarkFormValues,
  endpointOptions,
  isValidTimeout,
  type LevelInput,
  levelsProblem,
  nextName,
  toBenchmarkPayload,
} from "../lib/benchmark-form";
import type { Benchmark } from "../types";
import { useBenchmarkFormat } from "./use-benchmark-format";
import { useBenchmarkOptions } from "./use-benchmark-options";

export const useBenchmarkForm = () => {
  const { t } = useTranslation();
  const { number } = useBenchmarkFormat();
  const { current } = useWorkspace();
  const { show } = useNavigation();
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const form = useForm<Benchmark>({
    mode: "all",
    defaultValues: emptyBenchmarkFormValues(
      current && isValidWorkspace(current) ? current : "",
    ),
    refineCoreProps: {
      // The new benchmark is what the user wants to watch, not the list.
      redirect: false,
      onMutationSuccess: ({ data }) => {
        const { name, workspace } = data.metadata;
        show("benchmarks", name, "push", { workspace });
      },
      errorNotification: false,
      onMutationError: (error) => {
        if (!hasOwnText(error) && isDuplicateNameError(error)) {
          form.setError("metadata.name", {
            type: "server",
            message: t("benchmarks.errors.nameTaken"),
          });
          return;
        }
        setSubmitError(error);
      },
    },
    warnWhenUnsavedChanges: true,
  });

  const originalOnFinish = form.refineCore.onFinish;
  form.refineCore.onFinish = async (values) => {
    setSubmitError(null);
    return originalOnFinish(toBenchmarkPayload(values as BenchmarkFormValues));
  };

  const workspace = form.watch("metadata.workspace");
  const dataset = form.watch("dataset");
  const levels: LevelInput[] = form.watch("levels");
  const { endpoints, datasets } = useBenchmarkOptions(workspace);

  const { setValue } = form;
  useEffect(() => {
    if (!dataset && datasets?.length)
      setValue("dataset", defaultDataset(datasets));
  }, [dataset, datasets, setValue]);

  // The name follows the endpoint until the user writes one.
  const [suggestion, setSuggestion] = useState("");
  const pickEndpoint = (endpoint: string) => {
    setValue("endpoint", endpoint, { shouldDirty: true, shouldValidate: true });
    const name = form.getValues("metadata.name");
    const next = nextName(name, suggestion, endpoint);
    if (!next) return;
    setSuggestion(next);
    // ddu-override: the name field is filled from another field of this form
    setValue("metadata.name", next, { shouldValidate: true });
  };

  const setLevels = (next: LevelInput[]) =>
    setValue("levels", next, { shouldDirty: true, shouldValidate: true });

  const usable = endpoints && endpointOptions(endpoints);
  const timeoutProblem = !isValidTimeout(form.watch("timeout_minutes"));

  return {
    form,
    fields: (
      <>
        {submitError != null && (
          <CreateFailure error={submitError} workspace={workspace} />
        )}
        <Alert variant="info">
          <AlertDescription>{t("benchmarks.form.note")}</AlertDescription>
        </Alert>
        <FormCardGrid title={t("common.sections.basicInformation")}>
          <FormFieldGroup
            {...form}
            name="metadata.name"
            label={t("common.fields.name")}
            description={t("benchmarks.form.nameDescription")}
            required
            className="sm:col-span-2"
            rules={{
              required: t("benchmarks.validation.nameRequired"),
              pattern: {
                value: RESOURCE_NAME_PATTERN,
                message: t("benchmarks.validation.namePattern"),
              },
            }}
          >
            <Input />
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
              // Both belong to the workspace they were picked in.
              onChange: () => {
                setValue("endpoint", "");
                setValue("dataset", "");
              },
            }}
          >
            <WorkspaceField />
          </FormFieldGroup>
        </FormCardGrid>
        <FormCardGrid title={t("benchmarks.sections.target")}>
          <FormFieldGroup
            {...form}
            name="endpoint"
            label={t("benchmarks.fields.endpoint")}
            description={
              usable?.length === 0
                ? t("benchmarks.form.noEndpoint")
                : t("benchmarks.form.endpointDescription")
            }
            required
            className="sm:col-span-2"
            rules={{ required: t("benchmarks.validation.endpointRequired") }}
          >
            <FormCombobox
              placeholder={t("benchmarks.form.endpointPlaceholder")}
              disabled={!isValidWorkspace(workspace)}
              allowUnselect={false}
              options={usable}
              onChange={(value) => pickEndpoint(String(value))}
            />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="dataset"
            label={t("benchmarks.fields.dataset")}
            description={
              datasets?.length === 0
                ? t("benchmarks.form.noDataset")
                : t("benchmarks.form.datasetDescription")
            }
            required
            className="sm:col-span-2"
            rules={{ required: t("benchmarks.validation.datasetRequired") }}
          >
            <FormCombobox
              placeholder={t("benchmarks.form.datasetPlaceholder")}
              disabled={!isValidWorkspace(workspace)}
              allowUnselect={false}
              options={
                datasets &&
                datasetOptions(datasets, ({ requests, input, output }) =>
                  t("benchmarks.form.datasetSummary", {
                    requests: number(requests),
                    input: number(input),
                    output: number(output),
                  }),
                )
              }
            />
          </FormFieldGroup>
        </FormCardGrid>
        <FormCardGrid title={t("benchmarks.sections.load")}>
          <FormFieldGroup
            {...form}
            name="levels"
            label={t("benchmarks.fields.concurrency")}
            description={t("benchmarks.form.concurrencyDescription")}
            required
            className="sm:col-span-4"
            rules={{
              validate: (value: LevelInput[]) => {
                const problem = levelsProblem(value);
                return (
                  !problem || t(problem.key, { value: problem.concurrency })
                );
              },
            }}
          >
            <ConcurrencyInputs />
          </FormFieldGroup>
          <Disclosure
            title={t("benchmarks.form.advanced")}
            summary={t("benchmarks.form.advancedSummary")}
            className="sm:col-span-4"
            contentClassName="space-y-5"
            // An invalid value must stay in sight.
            open={advancedOpen || timeoutProblem}
            onOpenChange={setAdvancedOpen}
          >
            <div className="space-y-2">
              <p className="text-sm">{t("benchmarks.fields.levelRequests")}</p>
              <RequestInputs value={levels} onChange={setLevels} />
              <p className="text-xs text-muted-foreground">
                {t("benchmarks.form.requestsDescription")}
              </p>
            </div>
            <FormFieldGroup
              {...form}
              name="timeout_minutes"
              label={t("benchmarks.form.timeout")}
              description={t("benchmarks.form.timeoutDescription")}
              required
              className="max-w-sm"
              rules={{
                validate: (value: number | string) =>
                  isValidTimeout(value) || t("benchmarks.validation.timeout"),
              }}
            >
              <Input type="number" step={1} />
            </FormFieldGroup>
          </Disclosure>
        </FormCardGrid>
      </>
    ),
  };
};
