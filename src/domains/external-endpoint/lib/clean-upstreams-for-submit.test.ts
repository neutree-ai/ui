import { describe, expect, it } from "vitest";
import type { UpstreamSpec } from "@/domains/external-endpoint/types";
import { cleanUpstreamsForSubmit } from "./clean-upstreams-for-submit";

describe("cleanUpstreamsForSubmit", () => {
  const baseUpstream = {
    upstream: {
      url: "https://api.openai.com",
      supported_protocols: ["openai.chat" as const],
    },
    auth: { type: "bearer", credential: "" },
    model_mapping: { "gpt-4o": "gpt-4o" },
    models: null,
  };

  describe("create mode (isEdit=false)", () => {
    it("preserves empty credentials", () => {
      const result = cleanUpstreamsForSubmit([baseUpstream], false);
      expect(result[0].auth).toEqual({ type: "bearer", credential: "" });
    });

    it("preserves non-empty credentials", () => {
      const upstream = {
        ...baseUpstream,
        auth: { type: "bearer", credential: "sk-123" },
      };
      const result = cleanUpstreamsForSubmit([upstream], false);
      expect(result[0].auth?.credential).toBe("sk-123");
    });
  });

  describe("edit mode (isEdit=true)", () => {
    it("removes unchanged empty credential so backend retains existing value", () => {
      const result = cleanUpstreamsForSubmit([baseUpstream], true);
      expect(result[0].auth).toEqual({ type: "bearer" });
      expect("credential" in (result[0].auth ?? {})).toBe(false);
    });
    it("preserves touched empty credential", () => {
      const result = cleanUpstreamsForSubmit([baseUpstream], true, [
        { auth: { credential: true } },
      ]);
      expect(result[0].auth).toEqual({ type: "bearer", credential: "" });
    });

    it("preserves non-empty credential", () => {
      const upstream = {
        ...baseUpstream,
        auth: { type: "bearer", credential: "new-secret" },
      };
      const result = cleanUpstreamsForSubmit([upstream], true);
      expect(result[0].auth?.credential).toBe("new-secret");
    });

    it("handles upstream with null auth", () => {
      const upstream = { ...baseUpstream, auth: null };
      const result = cleanUpstreamsForSubmit([upstream], true);
      expect(result[0].auth).toBeNull();
    });

    it("handles multiple upstreams independently", () => {
      const upstreams = [
        { ...baseUpstream, auth: { type: "bearer", credential: "" } },
        {
          ...baseUpstream,
          auth: { type: "basic", credential: "keep-this" },
        },
        { ...baseUpstream, auth: null },
      ];
      const result = cleanUpstreamsForSubmit(upstreams, true);
      expect("credential" in (result[0].auth ?? {})).toBe(false);
      expect(result[1].auth?.credential).toBe("keep-this");
      expect(result[2].auth).toBeNull();
    });
  });

  describe("mutual exclusion", () => {
    it("deduplicates supported protocols without adding a default", () => {
      const result = cleanUpstreamsForSubmit(
        [
          {
            ...baseUpstream,
            upstream: {
              url: "https://api.openai.com",
              supported_protocols: [
                "anthropic.messages",
                "openai.chat",
                "anthropic.messages",
              ],
            },
          },
          {
            ...baseUpstream,
            upstream: { url: "https://empty.example", supported_protocols: [] },
          },
        ],
        false,
      );
      expect(
        result.map((upstream) => upstream.upstream?.supported_protocols),
      ).toEqual([["anthropic.messages", "openai.chat"], []]);
    });

    it("removes upstream and auth when endpoint_ref is set", () => {
      const upstream = {
        upstream: { url: "https://api.openai.com" },
        auth: { type: "bearer", credential: "sk-123" },
        endpoint_ref: "my-endpoint",
        model_mapping: { "gpt-4o": "gpt-4o" },
        models: null,
      };
      const result = cleanUpstreamsForSubmit([upstream], false);
      expect(result[0].endpoint_ref).toBe("my-endpoint");
      expect("upstream" in result[0]).toBe(false);
      expect("auth" in result[0]).toBe(false);
    });

    it("removes endpoint_ref when upstream url is set", () => {
      const upstream = {
        upstream: { url: "https://api.openai.com" },
        auth: { type: "bearer", credential: "sk-123" },
        endpoint_ref: "",
        model_mapping: { "gpt-4o": "gpt-4o" },
        models: null,
      };
      const result = cleanUpstreamsForSubmit([upstream], false);
      expect(result[0].upstream).toEqual({ url: "https://api.openai.com" });
      expect("endpoint_ref" in result[0]).toBe(false);
    });

    it("strips empty endpoint_ref (treated as external)", () => {
      const upstream = {
        upstream: { url: "https://example.com" },
        auth: { type: "bearer", credential: "" },
        endpoint_ref: "",
        model_mapping: {},
        models: null,
      };
      const result = cleanUpstreamsForSubmit([upstream], false);
      expect("endpoint_ref" in result[0]).toBe(false);
      expect(result[0].upstream).toEqual({ url: "https://example.com" });
    });

    it("handles endpoint_ref upstream in edit mode", () => {
      const upstream = {
        upstream: { url: "" },
        auth: { type: "bearer", credential: "" },
        endpoint_ref: "my-endpoint",
        model_mapping: {},
        models: null,
      };
      const result = cleanUpstreamsForSubmit([upstream], true);
      expect(result[0].endpoint_ref).toBe("my-endpoint");
      expect("upstream" in result[0]).toBe(false);
      expect("auth" in result[0]).toBe(false);
    });

    it("handles mixed upstream types in same batch", () => {
      const upstreams: UpstreamSpec[] = [
        {
          upstream: { url: "https://api.openai.com" },
          auth: { type: "bearer", credential: "sk-123" },
          endpoint_ref: "",
          model_mapping: {},
          models: null,
        },
        {
          upstream: { url: "" },
          auth: null,
          endpoint_ref: "internal-ep",
          model_mapping: { "gpt-4": "gpt-4" },
          models: null,
        },
      ];
      const result = cleanUpstreamsForSubmit(upstreams, false);
      // First: external
      expect("endpoint_ref" in result[0]).toBe(false);
      expect(result[0].upstream).toEqual({ url: "https://api.openai.com" });
      // Second: endpoint_ref
      expect(result[1].endpoint_ref).toBe("internal-ep");
      expect("upstream" in result[1]).toBe(false);
      expect("auth" in result[1]).toBe(false);
    });
  });
});
