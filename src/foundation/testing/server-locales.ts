import type { ServerLocales } from "@/foundation/server-locale/server-locales";

/** The server's answer with two languages, "English" (the fallback) and "Other", and one message, `a.b`. */
export const twoServerLocales: ServerLocales = {
  fallback: "en-US",
  locales: [
    { code: "en-US", nativeName: "English", messages: { a: { b: "Hello" } } },
    { code: "xx-YY", nativeName: "Other", messages: { a: { b: "Hi" } } },
  ],
};
