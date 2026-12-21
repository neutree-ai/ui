import { useEffect } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { resolveSupportedLocale, useTranslation } from "@/foundation/lib/i18n";
import { preferredServerLocale } from "./server-locales";
import { useServerLocales } from "./use-server-locales";

/**
 * Fills a blank language field with the UI language (or the server's
 * fallback) once the list arrives; a chosen value is kept. `setValue` leaves
 * the form unchanged for the unsaved-changes warning.
 */
export const usePreselectServerLocale = (
  form: Pick<UseFormReturn<FieldValues>, "getValues" | "setValue">,
  name: string,
  enabled: boolean,
) => {
  const { i18n } = useTranslation();
  const { isLoaded, locales, fallback } = useServerLocales();
  const uiLanguage = resolveSupportedLocale(i18n.resolvedLanguage);
  const { getValues, setValue } = form;
  useEffect(() => {
    if (!enabled || !isLoaded || getValues(name)) return;
    setValue(name, preferredServerLocale(locales, uiLanguage, fallback));
  }, [
    enabled,
    isLoaded,
    locales,
    fallback,
    uiLanguage,
    name,
    getValues,
    setValue,
  ]);
};
