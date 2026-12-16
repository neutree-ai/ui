import type { BaseOption } from "@refinedev/core";
import { type ComponentProps, type ElementRef, forwardRef } from "react";
import { endpointPhases } from "@/foundation/endpoint-phase/endpoint-phases";
import { useTranslation } from "@/foundation/lib/i18n";
import { FormCombobox } from "@/foundation/role/FormCombobox";
import { PhaseStatus } from "@/foundation/role/PhaseStatus";
import type { BaseStatus } from "@/foundation/types/basic-types";

/**
 * `status` is set only when the endpoint reports a phase (`endpointRefOptions`);
 * `deleted` marks a stored reference the endpoint list no longer has
 * (`endpointRefChoices`), shown as such and not selectable.
 */
export type EndpointOption = BaseOption & {
  status?: BaseStatus;
  deleted?: boolean;
};

type Props = Pick<ComponentProps<typeof FormCombobox>, "value" | "onChange"> & {
  options: EndpointOption[];
};

export const EndpointRefSelect = forwardRef<
  ElementRef<typeof FormCombobox>,
  Props
>((props, ref) => {
  const { t } = useTranslation();
  return (
    <FormCombobox
      {...props}
      options={props.options.map((option) =>
        option.deleted
          ? {
              ...option,
              disabled: true,
              label: t("external_endpoints.options.deletedEndpointRef", {
                name: option.label,
              }),
            }
          : option,
      )}
      ref={ref}
      placeholder={t("external_endpoints.placeholders.selectEndpointRef")}
      renderOption={(option) => {
        const endpoint = option as EndpointOption;
        return (
          <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
            <span className="truncate">{endpoint.label}</span>
            {endpoint.status ? (
              <span className="shrink-0">
                <PhaseStatus status={endpoint.status} phases={endpointPhases} />
              </span>
            ) : null}
          </span>
        );
      }}
    />
  );
});
EndpointRefSelect.displayName = "EndpointRefSelect";
