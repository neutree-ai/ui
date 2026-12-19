import { describe, expect, it } from "vitest";
import type { Engine } from "@/domains/engine/types";
import {
  engineCardView,
  engineListOrder,
  engineShowPath,
  engineVersionItems,
} from "./engine-display-list";

const engine = (
  name: string,
  { phase, versions = [] }: { phase?: string; versions?: string[] } = {},
) =>
  ({
    metadata: { name, workspace: "design-lab" },
    spec: {
      versions: versions.map((version) => ({ version, values_schema: {} })),
      supported_tasks: ["text-generation"],
    },
    status: phase ? { phase } : null,
  }) as unknown as Engine;

const names = (engines: Engine[]) => engines.map((e) => e.metadata.name);

describe("engineListOrder", () => {
  it("puts broken engines first, then sorts by name; no or unknown phase ranks as Created", () => {
    const engines = [
      engine("a-created", { phase: "Created" }),
      engine("b-failed", { phase: "Failed" }),
      engine("c-pending", { phase: "Pending" }),
      engine("f-unknown"),
      engine("e-deleted", { phase: "Deleted" }),
      engine("d-created", { phase: "Created" }),
      engine("c-unknown", { phase: "Unknown" }),
    ];

    expect(names(engineListOrder(engines, ""))).toEqual([
      "b-failed",
      "c-pending",
      "e-deleted",
      "a-created",
      "c-unknown",
      "d-created",
      "f-unknown",
    ]);
  });

  it("keeps the names containing the trimmed search, ignoring case", () => {
    const engines = [engine("vllm"), engine("sglang")];

    expect(names(engineListOrder(engines, "  LLM "))).toEqual(["vllm"]);
  });
});

describe("engineShowPath", () => {
  it("uses the given workspace, else the engine's own, never `undefined`", () => {
    const bare = {
      ...engine("vllm"),
      metadata: { name: "vllm" },
    } as unknown as Engine;

    expect(engineShowPath(engine("vllm"), "other")).toBe(
      "/other/engines/show/vllm",
    );
    expect(engineShowPath(engine("vllm"))).toBe(
      "/design-lab/engines/show/vllm",
    );
    expect(engineShowPath(bare)).toBe("//engines/show/vllm");
  });
});

describe("engineVersionItems", () => {
  it("lists versions newest first and marks only the first as latest", () => {
    const { spec } = engine("vllm", { versions: ["v0.13.0", "v0.24.0"] });

    expect(engineVersionItems(spec.versions)).toEqual([
      { version: "v0.24.0", latest: true },
      { version: "v0.13.0", latest: false },
    ]);
  });
});

describe("engineCardView", () => {
  it("labels the newest version, not the first the API returned", () => {
    const view = engineCardView(
      engine("vllm", { phase: "Created", versions: ["v0.17.1", "v0.24.0"] }),
    );

    expect(view).toMatchObject({
      name: "vllm",
      href: "/design-lab/engines/show/vllm",
      newestLabel: "v0.24.0",
      tasks: ["text-generation"],
      showsStatus: false,
    });
  });

  it("falls back for an engine without versions, tasks or status", () => {
    const bare = { ...engine("vllm"), spec: {} } as unknown as Engine;

    expect(engineCardView(bare)).toMatchObject({
      versions: [],
      newestLabel: null,
      tasks: [],
      showsStatus: false,
    });
  });
});
