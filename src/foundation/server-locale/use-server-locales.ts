import { useCustom } from "@refinedev/core";
import { i18n } from "@/foundation/lib/i18n";
import {
  addServerLocales,
  SERVER_LOCALES_URL,
  type ServerLocale,
  type ServerLocales,
} from "./server-locales";

const NO_LOCALES: ServerLocale[] = [];
const DEFAULT_FALLBACK = "en-US";

/**
 * The server's languages and their messages, read once per page load and
 * revalidated by the browser's ETag on the next one. A failure stays silent
 * and is retried in the background.
 */
export const useServerLocales = () => {
  const { data, isLoading, failureCount } = useCustom<ServerLocales>({
    url: SERVER_LOCALES_URL,
    method: "get",
    errorNotification: false,
    queryOptions: {
      staleTime: Number.POSITIVE_INFINITY,
      retry: true,
      // Before the subscribers re-render, so the new data and its text
      // appear together.
      onSuccess: (response) => addServerLocales(i18n, response.data),
    },
  });
  return {
    locales: data?.data.locales ?? NO_LOCALES,
    fallback: data?.data.fallback ?? DEFAULT_FALLBACK,
    isLoaded: !!data,
    // Until the first answer; after a failure the page goes on without it.
    isWaiting: isLoading && failureCount === 0,
  };
};
