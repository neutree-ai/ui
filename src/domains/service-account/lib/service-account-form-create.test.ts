import { expect, it } from "vitest";
import {
  createAccountValues,
  createNameErrorKey,
} from "./service-account-form-create";

it.each([
  ["  ", "service_accounts.validation.nameRequired"],
  ["a".repeat(64), "service_accounts.validation.nameFormat"],
  ["My_App", "service_accounts.validation.nameFormat"],
  [" my-app ", undefined],
])("validates the name %j", (name, key) => {
  expect(createNameErrorKey(name)).toBe(key);
});

it("trims the values and falls back to the name for a blank display name", () => {
  expect(
    createAccountValues({
      name: " app ",
      displayName: " ",
      description: " d ",
    }),
  ).toEqual({ name: "app", displayName: "app", description: "d" });
  expect(
    createAccountValues({ name: "app", displayName: " App ", description: "" }),
  ).toMatchObject({ displayName: "App" });
});
