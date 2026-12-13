import { useForm } from "@refinedev/react-hook-form";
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
import { VariablesInput } from "@/foundation/scene/VariablesInput";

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
        // Fresh data on every open, so the form starts from the stored value.
        cacheTime: 0,
        // The form edits a converted shape (blank secret, timeout as text, scope);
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

  const scope = form.watch("scope" as never) as unknown as ReceiverScope;
  const enabled = form.watch("spec.enabled");

  const scopeOptions = (["workspace", "global"] as const)
    .filter((value) => value === "workspace" || canCreateGlobal || isEdit)
    .map((value) => ({
      label: t(
        value === "global"
          ? "workspaces.options.global"
          : "common.fields.workspace",
      ),
      value,
    }));

  const urlMessages = {
    required: t("alert_receivers.validation.urlRequired"),
    scheme: t("alert_receivers.validation.urlScheme"),
    invalid: t("alert_receivers.validation.urlInvalid"),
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
          <FormFieldGroup
            {...form}
            name="spec.match_labels"
            label={t("alert_receivers.fields.matchLabels")}
            description={t("alert_receivers.descriptions.matchLabels")}
            className="col-span-4"
          >
            <VariablesInput schema={{}} />
          </FormFieldGroup>
        </FormCardGrid>
      </>
    ),
  };
};
