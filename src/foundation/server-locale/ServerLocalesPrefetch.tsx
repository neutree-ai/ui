import { useServerLocales } from "./use-server-locales";

/** Starts reading the server's text with the first page and keeps it cached. */
export function ServerLocalesPrefetch() {
  useServerLocales();
  return null;
}
