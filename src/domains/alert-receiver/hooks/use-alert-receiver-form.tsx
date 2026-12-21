import { useForm } from "@refinedev/react-hook-form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { WebhookDeliveryHint } from "@/domains/alert-receiver/components/WebhookDeliveryHint";
import { WebhookSecretInput } from "@/domains/alert-receiver/components/WebhookSecretInput";
import {
  type AlertReceiverFormValues,
  alertReceiverSaveError,
  DEFAULT_TIMEOUT_SECONDS,
  emptyAlertReceiverFormValues,
  isOneWorkspace,
  toAlertReceiverFormValues,
  toAlertReceiverPayload,
  validateLocale,
  validateMatchLabels,
  validateTimeoutSeconds,
  validateWebhookSecret,
  validateWebhookUrl,
} from "@/domains/alert-receiver/lib/alert-receiver-form";
import type { AlertReceiver } from "@/domains/alert-receiver/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { RESOURCE_NAME_PATTERN } from "@/foundation/role/validate";
import WorkspaceField from "@/foundation/role/WorkspaceField";
import FormCardGrid from "@/foundation/scene/FormCardGrid";
import { FormFieldGroup } from "@/foundation/scene/FormFieldGroup";
import { TlsTrustFields } from "@/foundation/scene/TlsTrustFields";
import { VariablesInput } from "@/foundation/scene/VariablesInput";
import { ServerLocaleSelect } from "@/foundation/server-locale/ServerLocaleSelect";
import { usePreselectServerLocale } from "@/foundation/server-locale/use-preselect-server-locale";
import { useServerLocales } from "@/foundation/server-locale/use-server-locales";

export const useAlertReceiverForm = ({
  action,
}: {
  action: "create" | "edit";
}) => {
  const { t } = useTranslation();
  const isEdit = action === "edit";
  const { isLoaded, locales } = useServerLocales();

  // Typed as the stored record: FormFieldGroup takes untyped form props.
  const form = useForm<AlertReceiver>({
    mode: "all",
    defaultValues: emptyAlertReceiverFormValues() as unknown as AlertReceiver,
    refineCoreProps: {
      queryOptions: {
        // Fresh data on every open, so the form starts from the stored value.
        cacheTime: 0,
        // The form edits a converted shape (blank secret, timeout as text,
        // workspace label in its own field);
        // toAlertReceiverFormValues is the inverse of toAlertReceiverSpec.
        select: (response) => ({
          ...response,
          data: toAlertReceiverFormValues(
            response.data as AlertReceiver,
          ) as unknown as AlertReceiver,
        }),
      },
      onMutationError: (error) => {
        const mapped = alertReceiverSaveError(error);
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

  usePreselectServerLocale(form, "spec.locale", !isEdit);

  const matchWorkspace = form.watch(
    "match_workspace" as never,
  ) as unknown as string;
  const enabled = form.watch("spec.enabled");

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
          name="spec.locale"
          label={t("alert_receivers.fields.locale")}
          description={t("alert_receivers.descriptions.locale")}
          required
          rules={{
            validate: (value: string) => {
              const error = validateLocale(
                value,
                isLoaded ? locales.map((locale) => locale.code) : undefined,
              );
              return error ? t(error) : true;
            },
          }}
        >
          <ServerLocaleSelect />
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
        <FormCardGrid
          title={t("alert_receivers.sections.webhook")}
          hint={<WebhookDeliveryHint />}
        >
          <FormFieldGroup
            {...form}
            name="spec.webhook.url"
            label={t("alert_receivers.fields.url")}
            required
            className="col-span-4"
            rules={{
              validate: (value: string) => {
                const error = validateWebhookUrl(value);
                return error ? t(error) : true;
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
            rules={{
              validate: (value: string) => {
                const error = validateWebhookSecret(value);
                return error ? t(error) : true;
              },
            }}
          >
            <WebhookSecretInput />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="spec.webhook.timeout_seconds"
            label={t("alert_receivers.fields.timeoutSeconds")}
            description={t("alert_receivers.descriptions.timeoutSeconds", {
              count: DEFAULT_TIMEOUT_SECONDS,
            })}
            rules={{
              validate: (value: string) => {
                const error = validateTimeoutSeconds(value);
                return error ? t(error) : true;
              },
            }}
          >
            <Input
              inputMode="numeric"
              placeholder={String(DEFAULT_TIMEOUT_SECONDS)}
            />
          </FormFieldGroup>
          <TlsTrustFields form={form} prefix="spec.webhook" validatePem />
        </FormCardGrid>
        <FormCardGrid title={t("alert_receivers.sections.routing")}>
          <FormFieldGroup
            {...form}
            name={"match_workspace" as never}
            label={t("common.fields.workspace")}
            description={
              isOneWorkspace(matchWorkspace)
                ? t("alert_receivers.descriptions.workspaceOne")
                : t("alert_receivers.descriptions.workspaceAll")
            }
            className="col-span-2"
          >
            <WorkspaceField allOption />
          </FormFieldGroup>
          <FormFieldGroup
            {...form}
            name="spec.match_labels"
            label={t("alert_receivers.fields.matchLabels")}
            description={t("alert_receivers.descriptions.matchLabels")}
            className="col-span-4"
            rules={{
              validate: (value: Record<string, string>) => {
                const error = validateMatchLabels(value);
                return error ? t(error) : true;
              },
            }}
          >
            <VariablesInput schema={{}} />
          </FormFieldGroup>
        </FormCardGrid>
      </>
    ),
  };
};
