import type {
  BuiltinItem,
  GuardrailConfig,
  PiiType,
} from "@/domains/gateway-policy/types";
import { bytes, headerToken, idError, validFieldValue } from "./validation";

const protectedHeaders = new Set([
  "authorization",
  "proxy-authorization",
  "host",
  "cookie",
  "set-cookie",
  "x-api-key",
  "apikey",
  "kong-apikey",
  "connection",
  "proxy-connection",
  "proxy-authenticate",
  "transfer-encoding",
  "te",
  "trailer",
  "upgrade",
  "keep-alive",
  "forwarded",
  "x-request-id",
]);
const protectedPrefixes = [
  "content-",
  "x-forwarded-",
  "x-neutree-internal-",
  "x-consumer-",
];
export const piiTypes: PiiType[] = [
  "email",
  "credit_card",
  "cn_phone",
  "cn_id_card",
];

export function prefixBytes(prefix: string) {
  return bytes.encode(prefix).length;
}

export function pasteKeywords(
  rows: string[],
  index: number,
  text: string,
  start: number,
  end: number,
) {
  const value = rows[index];
  const lines = (value.slice(0, start) + text + value.slice(end))
    .split(/\r\n?|\n/)
    .filter(Boolean);
  if (!lines.length) return rows;
  return [...rows.slice(0, index), ...lines, ...rows.slice(index + 1)];
}

export function newBuiltin(
  builtin: BuiltinItem["builtin"],
  id = "",
): BuiltinItem {
  switch (builtin) {
    case "header_modifier":
      return {
        id,
        builtin,
        fail_mode: "open",
        config: { headers: [{ name: "", value: "" }] },
      };
    case "system_prompt":
      return { id, builtin, fail_mode: "close", config: { prefix: "" } };
    case "content_guardrail":
      return { id, builtin, fail_mode: "close", config: {} };
  }
}

export function builtinPayload(item: BuiltinItem): BuiltinItem {
  const { id, fail_mode } = item;
  switch (item.builtin) {
    case "header_modifier":
      return {
        id,
        fail_mode,
        builtin: item.builtin,
        config: {
          headers: item.config.headers.map(({ name, value }) => ({
            name,
            value,
          })),
        },
      };
    case "system_prompt":
      return {
        id,
        fail_mode,
        builtin: item.builtin,
        config: { prefix: item.config.prefix },
      };
    case "content_guardrail": {
      const { keywords, keyword_action, deny_message, pii_types, pii_action } =
        item.config;
      const config: GuardrailConfig = {};
      if (keywords?.length) {
        config.keywords = keywords;
        config.keyword_action = keyword_action;
        if (keyword_action === "deny" && deny_message?.trim())
          config.deny_message = deny_message;
      }
      if (pii_types?.length) {
        config.pii_types = pii_types;
        config.pii_action = pii_action;
      }
      return { id, fail_mode, builtin: item.builtin, config };
    }
  }
}

export function builtinFields(item: BuiltinItem) {
  switch (item.builtin) {
    case "header_modifier":
      return {
        header: item,
        canAdd: item.config.headers.length < 8,
        canRemove: item.config.headers.length > 1,
      };
    case "system_prompt":
      return { prompt: item };
    case "content_guardrail":
      return { guard: item };
  }
}

export function builtinErrors(item: BuiltinItem) {
  const errors: Record<string, string> = {};
  const id = idError(item.id, []);
  if (id) errors.id = id;
  switch (item.builtin) {
    case "header_modifier": {
      const { headers } = item.config;
      if (!headers.length || headers.length > 8) errors.headers = "headers";
      const seen = new Set<string>();
      headers.forEach(({ name, value }, i) => {
        const lower = name.toLowerCase();
        if (!headerToken.test(name) || name.length > 128)
          errors[`name${i}`] = "headerName";
        else if (
          protectedHeaders.has(lower) ||
          protectedPrefixes.some((prefix) => lower.startsWith(prefix))
        )
          errors[`name${i}`] = "protected";
        else if (seen.has(lower)) errors[`name${i}`] = "duplicateHeader";
        seen.add(lower);
        if (!validFieldValue(value)) errors[`value${i}`] = "headerValue";
      });
      break;
    }
    case "system_prompt": {
      const { prefix } = item.config;
      if (!prefix.trim() || bytes.encode(prefix).length > 4096)
        errors.prefix = "prefix";
      break;
    }
    case "content_guardrail": {
      const { keywords, keyword_action, deny_message, pii_types, pii_action } =
        item.config;
      if (!keywords && !pii_types) errors.detection = "detection";
      if (keywords) {
        if (!keywords.length || keywords.length > 32)
          errors.keywords = "keywords";
        const seen = new Set<string>();
        keywords.forEach((word, i) => {
          if (!word.trim()) errors[`keyword${i}`] = "blank";
          else if (bytes.encode(word).length > 64)
            errors[`keyword${i}`] = "tooLong";
          else if (seen.has(word)) errors[`keyword${i}`] = "duplicateKeyword";
          seen.add(word);
        });
        if (!keyword_action) errors.keyword_action = "option";
        if (
          keyword_action === "deny" &&
          deny_message?.trim() &&
          bytes.encode(deny_message).length > 512
        )
          errors.deny_message = "denyMessage";
      }
      if (pii_types) {
        if (
          !pii_types.length ||
          pii_types.some((k) => !piiTypes.includes(k)) ||
          new Set(pii_types).size !== pii_types.length
        )
          errors.pii_types = "pii";
        if (!pii_action) errors.pii_action = "option";
      }
    }
  }
  return errors;
}
