import type { i18n as I18n } from "i18next";

/** One language the server writes text in, with its messages. */
export type ServerLocale = {
  code: string;
  nativeName: string;
  messages: Record<string, unknown>;
};

/** `GET /api/v1/locales`. */
export type ServerLocales = {
  fallback: string;
  locales: ServerLocale[];
};

export const SERVER_LOCALES_URL = "/locales";

/** Kept apart from the UI's own `translation` keys. */
export const SERVER_NAMESPACE = "server";

/** Adds every locale's messages to the `server` namespace. */
export const addServerLocales = (i18n: I18n, data: ServerLocales) => {
  for (const locale of data.locales) {
    i18n.addResourceBundle(
      locale.code,
      SERVER_NAMESPACE,
      locale.messages,
      true,
      true,
    );
  }
};

/** The UI language when the server has it, else the server's fallback. */
export const preferredServerLocale = (
  locales: ServerLocale[],
  uiLanguage: string,
  fallback: string,
): string =>
  locales.some((locale) => locale.code === uiLanguage) ? uiLanguage : fallback;

/** A locale as people read it: its native name, else the code. */
export const serverLocaleLabel = (
  locales: ServerLocale[],
  code: string | null | undefined,
): string | null =>
  code
    ? (locales.find((locale) => locale.code === code)?.nativeName ?? code)
    : null;
