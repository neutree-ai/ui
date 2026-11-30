import { describe, expect, it } from "vitest";
import { sortUsageDetails, usageDetailRow } from "./model-usage-display-detail";

const fact = (over: Partial<Parameters<typeof usageDetailRow>[0]> = {}) => ({
  date: "2026-09-07",
  endpoint_type: "endpoint",
  endpoint_name: "chat",
  model_name: "qwen",
  usage: 30,
  prompt_tokens: 10,
  completion_tokens: 20,
  who: { key: "u1" },
  ...over,
});

describe("sortUsageDetails", () => {
  it("puts the newest day first, then the larger usage", () => {
    const rows = [
      fact({ date: "2026-09-06", usage: 99 }),
      fact({ usage: 1 }),
      fact({ usage: 5 }),
    ];
    expect(sortUsageDetails(rows).map((r) => `${r.date}:${r.usage}`)).toEqual([
      "2026-09-07:5",
      "2026-09-07:1",
      "2026-09-06:99",
    ]);
  });
});

describe("usageDetailRow", () => {
  it.each([
    { type: "external-endpoint", kind: "external" },
    { type: "endpoint", kind: "internal" },
    { type: null, kind: null },
  ])("endpoint type $type -> $kind", ({ type, kind }) => {
    expect(usageDetailRow(fact({ endpoint_type: type }), 0).endpointKind).toBe(
      kind,
    );
  });

  it("shows the day as M/D, blanks as missing and missing counts as zero", () => {
    expect(
      usageDetailRow(
        fact({
          endpoint_name: "",
          model_name: null,
          prompt_tokens: null,
          completion_tokens: null,
        }),
        0,
      ),
    ).toMatchObject({
      day: "9/7",
      endpoint: null,
      model: null,
      requests: 0,
      prompt: 0,
      completion: 0,
      total: 30,
    });
  });
});
