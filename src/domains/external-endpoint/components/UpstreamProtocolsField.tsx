import { forwardRef } from "react";
import { useTranslation } from "@/foundation/lib/i18n";
import { SegmentedControl } from "@/foundation/type/SegmentedControl";
import {
  getUpstreamProtocolSelection,
  OPENAI_PROTOCOL_MODE_OPTIONS,
  protocolsForFamily,
  protocolsForOpenAIMode,
  UPSTREAM_PROTOCOL_FAMILY_OPTIONS,
  UPSTREAM_PROTOCOL_LABEL_KEYS,
} from "../lib/upstream-protocols";
import type { UpstreamProtocol } from "../types";

type Props = {
  value?: UpstreamProtocol[] | null;
  onChange?: (value: UpstreamProtocol[]) => void;
};

const UpstreamProtocolsField = forwardRef<HTMLDivElement, Props>(
  ({ value, onChange }, ref) => {
    const { t } = useTranslation();
    const selection = getUpstreamProtocolSelection(value);

    return (
      <div ref={ref} className="space-y-2.5">
        <SegmentedControl
          ariaLabel={t("external_endpoints.fields.supportedProtocols")}
          value={selection.family}
          items={UPSTREAM_PROTOCOL_FAMILY_OPTIONS.map((option) => ({
            value: option.value,
            label: t(option.labelKey),
          }))}
          onValueChange={(family) => {
            if (family !== selection.family) {
              onChange?.(protocolsForFamily(family));
            }
          }}
        />
        {selection.family === "openai" && (
          <div>
            <SegmentedControl
              size="sm"
              ariaLabel={t("external_endpoints.fields.openaiProtocols")}
              value={selection.openAIMode}
              items={OPENAI_PROTOCOL_MODE_OPTIONS.map((option) => ({
                value: option.value,
                label: t(option.labelKey),
              }))}
              onValueChange={(mode) => onChange?.(protocolsForOpenAIMode(mode))}
            />
          </div>
        )}
        {selection.mixed && (
          <p className="text-xs text-muted-foreground">
            {t("external_endpoints.messages.mixedProtocolsHint", {
              protocols: selection.protocols
                .map((protocol) => t(UPSTREAM_PROTOCOL_LABEL_KEYS[protocol]))
                .join(", "),
            })}
          </p>
        )}
      </div>
    );
  },
);

UpstreamProtocolsField.displayName = "UpstreamProtocolsField";

export default UpstreamProtocolsField;
