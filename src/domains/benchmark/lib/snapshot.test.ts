import { expect, it } from "vitest";
import type { BenchmarkDatasetRef } from "../types";
import { hasSameContents } from "./snapshot";

const dataset = (content_sha256?: string) =>
  ({ status: { content_sha256 } }) as BenchmarkDatasetRef;

it.each([
  ["the same contents", dataset("a"), "a", true],
  ["other contents under that name", dataset("b"), "a", false],
  ["contents unknown on both sides", dataset(), undefined, false],
])("%s -> %s", (_, now, content_sha256, same) => {
  expect(hasSameContents(now, { name: "x", content_sha256 })).toBe(same);
});
