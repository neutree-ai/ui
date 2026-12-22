import { describe, expect, it } from "vitest";
import {
  type ApiKeySearchCandidate,
  apiKeyFilterLabelProps,
  matchesApiKeyQuery,
} from "./api-key-search";

const key: ApiKeySearchCandidate = {
  id: "key-9f8e7d6c",
  metadata: {
    name: "analytics-pipeline",
    display_name: "Analytics Prod",
  },
  spec: {
    description: "TOS 使用 — nightly ETL",
  },
};

describe("matchesApiKeyQuery", () => {
  it("matches any key when query is empty or whitespace", () => {
    expect(matchesApiKeyQuery(key, "")).toBe(true);
    expect(matchesApiKeyQuery(key, "   \t ")).toBe(true);
  });

  it("matches display_name case-insensitively with surrounding whitespace", () => {
    expect(matchesApiKeyQuery(key, "  analytics prod  ")).toBe(true);
    expect(matchesApiKeyQuery(key, "PROD")).toBe(true);
  });

  it("matches technical metadata.name case-insensitively", () => {
    expect(matchesApiKeyQuery(key, "PIPELINE")).toBe(true);
  });

  it("matches spec.description case-insensitively", () => {
    expect(matchesApiKeyQuery(key, "tos 使用")).toBe(true);
    expect(matchesApiKeyQuery(key, "NIGHTLY")).toBe(true);
  });

  it("matches id case-insensitively", () => {
    expect(matchesApiKeyQuery(key, "9F8E7D")).toBe(true);
  });

  it("returns false when no field matches", () => {
    expect(matchesApiKeyQuery(key, "billing-prod")).toBe(false);
  });

  it("handles keys with missing metadata or spec", () => {
    const minimal: ApiKeySearchCandidate = { id: "deleted-uuid-123" };
    expect(matchesApiKeyQuery(minimal, "uuid-123")).toBe(true);
    expect(matchesApiKeyQuery(minimal, "other")).toBe(false);
  });
});

describe("apiKeyFilterLabelProps", () => {
  it("extracts display name, technical name and description", () => {
    expect(apiKeyFilterLabelProps(key)).toEqual({
      name: "analytics-pipeline",
      displayName: "Analytics Prod",
      description: "TOS 使用 — nightly ETL",
    });
  });

  it("falls back to id when technical name is absent", () => {
    expect(apiKeyFilterLabelProps({ id: "deleted-uuid-123" })).toEqual({
      name: "deleted-uuid-123",
      displayName: undefined,
      description: undefined,
    });
  });
});
