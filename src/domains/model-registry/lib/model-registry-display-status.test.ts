import { expect, it } from "vitest";
import type { ModelRegistry } from "@/domains/model-registry/types";
import {
  registryOutageView,
  registryStatsView,
} from "./model-registry-display-status";

const registry = (
  visibility: ModelRegistry["visibility"],
  status: Partial<NonNullable<ModelRegistry["status"]>> = {},
) => ({ metadata: { name: "r" }, status, visibility }) as ModelRegistry;
const stats = { model_count: 5, storage_bytes: 1024, stats_updated_at: "t" };

it.each([
  ["public", stats, "notCounted"],
  ["private", undefined, "collecting"],
  // An unselected visibility is not read as public.
  [undefined, undefined, "collecting"],
  ["private", stats, "measured"],
] as const)("a %s registry with stats %j shows %s", (visibility, s, state) => {
  expect(registryStatsView(registry(visibility, { stats: s })).state).toBe(
    state,
  );
});

it("carries the measured counters and when they were taken", () => {
  expect(registryStatsView(registry("private", { stats }))).toEqual({
    state: "measured",
    modelCount: 5,
    storageBytes: 1024,
    updatedAt: "t",
  });
});

it("states the server's error and last check, null when absent", () => {
  expect(
    registryOutageView(
      registry("private", { error_message: "refused", last_checked_at: "t" }),
    ),
  ).toEqual({ errorMessage: "refused", lastCheckedAt: "t" });
  expect(
    registryOutageView(registry("private", { error_message: "" })),
  ).toEqual({ errorMessage: null, lastCheckedAt: null });
});
