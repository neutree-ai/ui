import { forwardRef } from "react";
import { useTranslation } from "@/foundation/lib/i18n";
import { FormSelect } from "@/foundation/role/FormSelect";
import { useServerLocales } from "./use-server-locales";

type Props = {
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
};

/** Picks one of the server's languages; the list comes from the server. */
export const ServerLocaleSelect = forwardRef<HTMLDivElement, Props>(
  ({ value, onChange, disabled }, ref) => {
    const { t } = useTranslation();
    const { locales, isLoaded } = useServerLocales();
    const options = locales.map((locale) => ({
      value: locale.code,
      label: locale.nativeName,
    }));
    // A stored code the server no longer has still shows, so it can be replaced.
    if (
      isLoaded &&
      value &&
      !options.some((option) => option.value === value)
    ) {
      options.push({ value, label: value });
    }
    return (
      <FormSelect
        ref={ref}
        value={value || undefined}
        onChange={onChange}
        options={options}
        disabled={disabled || !isLoaded}
        placeholder={
          isLoaded ? t("common.placeholders.selectLanguage") : t("loading")
        }
      />
    );
  },
);

ServerLocaleSelect.displayName = "ServerLocaleSelect";
