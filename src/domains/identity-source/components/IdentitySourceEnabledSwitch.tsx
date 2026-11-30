import { useUpdate } from "@refinedev/core";
import { Switch } from "@/components/ui/switch";
import {
  enabledSwitchState,
  enabledToggleValues,
} from "@/domains/identity-source/lib/identity-source-display-show";
import { identitySourceErrorMessage } from "@/domains/identity-source/lib/identity-source-errors";
import type { IdentitySource } from "@/domains/identity-source/types";
import { useTranslation } from "@/foundation/lib/i18n";
import { displayName } from "@/foundation/role/display-name";
import { getErrorMessage } from "@/foundation/scene/error-message";

/** Turns a source on or off for login; see enabledToggleValues for the update. */
export function IdentitySourceEnabledSwitch({
  record,
  disabled,
}: {
  record: IdentitySource;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const { mutate, isLoading } = useUpdate();
  const state = enabledSwitchState(record);
  const name = displayName(record.metadata);

  return (
    <Switch
      checked={state.checked}
      disabled={disabled || isLoading || state.locked}
      aria-label={t("identity_sources.actions.toggleEnabled", { name })}
      data-testid={`identity-source-enabled-${state.name}`}
      onCheckedChange={(checked) =>
        mutate({
          resource: "identity_sources",
          id: state.name,
          meta: { idColumnName: "metadata->name" },
          values: enabledToggleValues(record, checked),
          successNotification: () => ({
            type: "success",
            message: t(
              checked
                ? "identity_sources.messages.enabled"
                : "identity_sources.messages.disabled",
              { name },
            ),
          }),
          errorNotification: (error) => ({
            type: "error",
            message: t("identity_sources.messages.toggleFailed", { name }),
            description:
              identitySourceErrorMessage(t, error) ??
              getErrorMessage(error, t("pages.error.unknown")),
          }),
        })
      }
    />
  );
}
