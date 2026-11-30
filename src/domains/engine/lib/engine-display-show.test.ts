import { describe, expect, it } from "vitest";
import type { Engine } from "@/domains/engine/types";
import { engineShowView } from "./engine-display-show";

const engine = (...versions: string[]) =>
  ({
    metadata: { name: "vllm", workspace: "design-lab" },
    spec: {
      versions: versions.map((version) => ({
        version,
        values_schema: { title: version },
      })),
    },
    status: null,
  }) as unknown as Engine;

describe("engineShowView", () => {
  it.each([
    { query: null, selected: "v0.24.0" },
    { query: "v0.8.5", selected: "v0.8.5" },
    { query: "v9.9.9", selected: "v0.24.0" },
  ])("selects $selected for ?version=$query", ({ query, selected }) => {
    const view = engineShowView(engine("v0.8.5", "v0.24.0"), query);

    expect(view.selected).toEqual({
      version: selected,
      valuesSchema: { title: selected },
    });
    expect(
      view.versionList.filter((item) => item.current).map((i) => i.version),
    ).toEqual([selected]);
  });

  it("lists versions newest first, each linking to itself with an encoded query", () => {
    const view = engineShowView(engine("v1.0.0", "v1.1.0+debug"), null);

    expect(view.versionList).toEqual([
      {
        version: "v1.1.0+debug",
        latest: true,
        current: true,
        href: "/design-lab/engines/show/vllm?version=v1.1.0%2Bdebug",
      },
      {
        version: "v1.0.0",
        latest: false,
        current: false,
        href: "/design-lab/engines/show/vllm?version=v1.0.0",
      },
    ]);
  });

  it.each([
    { versions: ["v0.3.7"], selected: "v0.3.7" },
    { versions: [], selected: undefined },
  ])(
    "draws no list for $versions.length version(s)",
    ({ versions, selected }) => {
      const view = engineShowView(engine(...versions), null);

      expect(view.versionList).toEqual([]);
      expect(view.selected?.version).toBe(selected);
    },
  );
});
