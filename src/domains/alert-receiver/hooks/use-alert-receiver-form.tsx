import { useForm } from "@refinedev/react-hook-form";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { WebhookDeliveryHelp } from "@/domains/alert-receiver/components/WebhookDeliveryHelp";
import {
  ALERT_RECEIVER_ERRORS,
  type AlertReceiverFormValues,
  DEFAULT_TIMEOUT_SECONDS,
  emptyAlertReceiverFormValues,
  type ReceiverScope,
  toAlertReceiverFormValues,
  toAlertReceiverPayload,
  validateMatchLabel,
  validateTimeoutSeconds,
  validateWebhookUrl,
} from "@/domains/alert-receiver/lib/alert-receiver-form";
import type { AlertReceiver } from "@/domains/alert-receiver/types";
import { useHasGlobalPermission } from "@/foundation/hooks/use-has-permission";
import {
  isValidWorkspace,
  useWorkspace,
} from "@/foundation/hooks/use-workspace";
import { useTranslation } from "@/foundation/lib/i18n";
import { FormSelect } from "@/foundation/role/FormSelect";
import { RESOURCE_NAME_PATTERN } from "@/foundation/role/validate";
import WorkspaceField from "@/foundation/role/WorkspaceField";
import { getApiErrorCode } from "@/foundation/scene/api-error-code";
import FormCardGrid from "@/foundation/scene/FormCardGrid";
import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";
import { useRefineFieldArray } from "@/foundation/scene/use-refine-field-array";

export const useAlertReceiverForm = ({
  action,
}: {
  action: "create" | "edit";
}) => {
  const { t } = useTranslation();
  const isEdit = action === "edit";
  const { current: currentWorkspace } = useWorkspace();
  // A global receiver needs a global grant; the server refuses it otherwise.
  const { allowed: canCreateGlobal } = useHasGlobalPermission(
    "alert_receiver:create",
  );

  const form = useForm<AlertReceiver>({
    mode: "all",
    defaultValues: emptyAlertReceiverFormValues(
      isValidWorkspace(currentWorkspace) ? currentWorkspace : "",
    ) as unknown as AlertReceiver,
    refineCoreProps: {
      queryOptions: {
        // Fresh data on every open, so the label rows start from the stored value.
        cacheTime: 0,
        // The form edits a converted shape (label rows, timeout as text, scope);
        // toAlertReceiverFormValues is the inverse of toAlertReceiverSpec.
        select: (response) => ({
          ...response,
          data: toAlertReceiverFormValues(
            response.data as AlertReceiver,
          ) as unknown as AlertReceiver,
        }),
      },
      onMutationError: (error) => {
        const mapped = ALERT_RECEIVER_ERRORS[getApiErrorCode(error) ?? ""];
        if (mapped) {
          form.setError(mapped.field as "spec", {
            type: "server",
            message: t(mapped.message),
          });
        }
      },
    },
    warnWhenUnsavedChanges: true,
  });

  const originalOnFinish = form.refineCore.onFinish;
  form.refineCore.onFinish = async (values) =>
    originalOnFinish(
      toAlertReceiverPayload(
        values as unknown as AlertReceiverFormValues,
        action,
      ),
    );

  const {
    fields: labelRows,
    append: appendLabel,
    remove: removeLabel,
  } = useRefineFieldArray({
    control: form.control,
    name: "spec.match_labels" as never,
    refineForm: form,
  });

  const scope = form.watch("scope" as never) as unknown as ReceiverScope;
  const enabled = form.watch("spec.enabled");
  const matchLabelsError = (
    form.formState.errors.spec as { match_labels?: { message?: string } }
  )?.match_labels?.message;

  const scopeOptions = (["workspace", "global"] as const)
    .filter((value) => value === "workspace" || canCreateGlobal || isEdit)
    .map((value) => ({ label: t(`alert_receivers.scopes.${value}`), value }));

  const urlMessages = {
    required: t("alert_receivers.validation.urlRequired"),
    scheme: t("alert_receivers.validation.urlScheme"),
    invalid: t("alert_receivers.validation.urlInvalid"),
  };
  const labelError = (values: unknown, index: number) =>
    validateMatchLabel(
      (values as AlertReceiverFormValues).spec.match_labels,
      index,
    );
  const labelMessages = {
    keyRequired: t("alert_receivers.validation.labelKeyRequired"),
    valueRequired: t("alert_receivers.validation.labelValueRequired"),
    duplicate: t("alert_receivers.validation.labelKeyDuplicate"),
  };

  return {
    form,
    metadataFields: (
      <FormCardGrid title={t("common.sections.basicInformation")}>
        <FormFieldGroup
          {...form}
          name="metadata.name"
          label={t("common.fields.name")}
          description={
            isEdit ? undefined : t("alert_receivers.descriptions.name")
          }
          required
          rules={{
            required: t("alert_receivers.validation.nameRequired"),
            pattern: {
              value: RESOURCE_NAME_PATTERN,
              message: t("alert_receivers.validation.namePattern"),
            },
          }}
        >
          <Input
            placeholder={t("alert_receivers.placeholders.name")}
            disabled={isEdit}
          />
        </FormFieldGroup>
        <FormFieldGroup
          {...form}
          name="metadata.display_name"
          label={t("alert_receivers.fields.displayName")}
          description={t("alert_receivers.descriptions.displayName")}
        >
          <Input placeholder={t("alert_receivers.placeholders.displayName")} />
        </FormFieldGroup>
        <FormFieldGroup
          {...form}
          name={"scope" as never}
          label={t("alert_receivers.fields.scope")}
          description={t(`alert_receivers.descriptions.scope_${scope}`)}
        >
          <FormSelect
            disabled={isEdit || scopeOptions.length < 2}
            options={scopeOptions}
          />
        </FormFieldGroup>
        <FormFieldGroup
          {...form}
          name="metadata.workspace"
          label={t("common.fields.workspace")}
          required
          className={scope === "workspace" ? "" : "hidden"}
          rules={{
            validate: (value: string, values) =>
              (values as unknown as AlertReceiverFormValues).scope !==
                "workspace" ||
              isValidWorkspace(value) ||
              t("common.validation.workspaceRequired"),
          }}
        >
          <WorkspaceField disabled={isEdit} />
        </FormFieldGroup>
        <FormFieldGroup
          {...form}
          name="spec.enabled"
          label={t("alert_receivers.fields.enabled")}
          description={t("alert_receivers.descriptions.enabled")}
          isCheckbox
          className="col-span-4"
        >
          <Switch
            checked={enabled === true}
            onCheckedChange={(checked) =>
              form.setValue("spec.enabled", checked, { shouldDirty: true })
            }
          />
        </FormFieldGroup>
      </FormCardGrid>
    ),
    specFields: (
      <>
        <FormCardGrid title={t("alert_receivers.sections.webhook")}>
          <FormFieldGroup
            {...form}
            name="spec.webhook.url"
            label={t("alert_receivers.fields.url")}
            required
            className="col-span-4"
            rules={{
              validate: (value: string) => {
                const error = validateWebhookUrl(value);
                return error ? urlMessages[error] : true;
              },
            }}
          >
            <Input placeholder={t("alert_receivers.placeholders.url")} />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="spec.webhook.secret"
            label={t("alert_receivers.fields.secret")}
            description={
              isEdit
                ? t("alert_receivers.descriptions.secretKeep")
                : t("alert_receivers.descriptions.secret")
            }
            className="col-span-2"
          >
            <Input type="password" autoComplete="new-password" />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="spec.webhook.timeout_seconds"
            label={t("alert_receivers.fields.timeoutSeconds")}
            description={t("alert_receivers.descriptions.timeoutSeconds", {
              count: DEFAULT_TIMEOUT_SECONDS,
            })}
            rules={{
              validate: (value: string) =>
                !validateTimeoutSeconds(value) ||
                t("alert_receivers.validation.timeoutRange"),
            }}
          >
            <Input
              inputMode="numeric"
              placeholder={String(DEFAULT_TIMEOUT_SECONDS)}
            />
          </FormFieldGroup>
          <div className="col-span-4">
            <WebhookDeliveryHelp />
          </div>
        </FormCardGrid>
        <FormCardGrid title={t("alert_receivers.sections.routing")}>
          <div className="col-span-4 space-y-2">
            <div className="text-sm text-muted-foreground">
              {t("alert_receivers.descriptions.matchLabels")}
            </div>
            {labelRows.map((row, index) => (
              <div key={row.id} className="flex items-start gap-3">
                <FormFieldGroup
                  {...form}
                  name={`spec.match_labels.${index}.key` as never}
                  className="flex-1"
                  rules={{
                    validate: (_: string, values) => {
                      const error = labelError(values, index);
                      return error && error !== "valueRequired"
                        ? labelMessages[error]
                        : true;
                    },
                  }}
                >
                  <Input
                    aria-label={t("alert_receivers.fields.labelName")}
                    placeholder={t("alert_receivers.placeholders.labelName")}
                  />
                </FormFieldGroup>
                <FormFieldGroup
                  {...form}
                  name={`spec.match_labels.${index}.value` as never}
                  className="flex-1"
                  rules={{
                    validate: (_: string, values) =>
                      labelError(values, index) !== "valueRequired" ||
                      labelMessages.valueRequired,
                  }}
                >
                  <Input
                    aria-label={t("alert_receivers.fields.labelValue")}
                    placeholder={t("alert_receivers.placeholders.labelValue")}
                  />
                </FormFieldGroup>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title={t("alert_receivers.buttons.removeLabel")}
                  aria-label={t("alert_receivers.buttons.removeLabel")}
                  onClick={() => removeLabel(index)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            {matchLabelsError && (
              <p className="text-sm font-medium text-destructive">
                {matchLabelsError}
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => appendLabel({ key: "", value: "" } as never)}
            >
              <Plus className="mr-1 h-4 w-4" />
              {t("alert_receivers.buttons.addLabel")}
            </Button>
          </div>
        </FormCardGrid>
      </>
    ),
  };
};
