import i18next from "i18next";
import { describe, expect, it } from "vitest";
import {
  addServerLocales,
  preferredServerLocale,
  serverLocaleLabel,
} from "./server-locales";

const locales = [
  { code: "en-US", nativeName: "English", messages: { a: { b: "Hello" } } },
  { code: "xx-YY", nativeName: "Other", messages: { a: { b: "Hi" } } },
];

describe("server locales", () => {
  it("adds every language to the server namespace, apart from the UI's keys", async () => {
    const i18n = i18next.createInstance();
    await i18n.init({
      lng: "xx-YY",
      fallbackLng: "en-US",
      resources: { "en-US": { translation: { a: { b: "UI" } } } },
    });

    addServerLocales(i18n, { fallback: "en-US", locales });
    const key = "a.b";

    expect(i18n.t(key, { ns: "server" })).toBe("Hi");
    expect(i18n.t(key, { ns: "server", lng: "en-US" })).toBe("Hello");
    expect(i18n.t(key, { ns: "server", lng: "zz" })).toBe("Hello");
    expect(i18n.t(key, { lng: "en-US" })).toBe("UI");
  });

  it.each([
    { ui: "xx-YY", picked: "xx-YY" },
    { ui: "zz-ZZ", picked: "en-US" },
  ])("UI language $ui preselects $picked", ({ ui, picked }) => {
    expect(preferredServerLocale(locales, ui, "en-US")).toBe(picked);
  });

  it.each([
    { code: "xx-YY", label: "Other" },
    { code: "gone", label: "gone" },
    { code: "", label: null },
  ])("code '$code' reads as $label", ({ code, label }) => {
    expect(serverLocaleLabel(locales, code)).toBe(label);
  });
});
