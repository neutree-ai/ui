import { describe, expect, it } from "vitest";
import {
  rotatedKeySecret,
  rotateResetErrorMessage,
} from "./api-key-rotate-reset";

const t = (key: string) => key;

describe("rotateResetErrorMessage", () => {
  it.each([
    ["42501", "api_keys.keyActions.errors.permission"],
    ["10335", "api_keys.keyActions.errors.deleting"],
    ["10336", "api_keys.keyActions.errors.expired"],
    ["10337", "api_keys.keyActions.errors.noModelLimit"],
    ["10338", "api_keys.keyActions.errors.noQuota"],
  ])("translates %s", (code, key) => {
    expect(rotateResetErrorMessage(t, { code }, "fallback")).toBe(key);
  });
});

describe("rotatedKeySecret", () => {
  it.each([
    ["sk_new", "sk_new"],
    ["", null],
    [null, null],
    [{ sk_value: "x" }, null],
  ])("%j -> %j", (data, secret) => {
    expect(rotatedKeySecret(data)).toBe(secret);
  });
});
