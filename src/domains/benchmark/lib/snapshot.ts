import type { CrudFilter } from "@refinedev/core";
import type { BenchmarkDatasetRef, DatasetSnapshot } from "../types";

/** Finds the dataset that has the snapshot's name now. */
export const snapshotFilters = (
  snapshot: DatasetSnapshot | null | undefined,
): CrudFilter[] => [
  {
    field: "metadata->name",
    operator: "eq",
    value: JSON.stringify(snapshot?.name),
  },
];

/** The same contents, so the same requests: not a later dataset of that name. */
export const hasSameContents = (
  { status }: BenchmarkDatasetRef,
  snapshot: DatasetSnapshot | null | undefined,
): boolean =>
  !!snapshot?.content_sha256 &&
  status?.content_sha256 === snapshot.content_sha256;
