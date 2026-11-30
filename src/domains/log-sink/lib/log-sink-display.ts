import type { TFunction } from "i18next";
import { S3_DEFAULT_KEY_PREFIX } from "@/domains/log-sink/lib/log-sink-form";
import type { LogSink, LogSinkSpec } from "@/domains/log-sink/types";
import type { DeleteConfirmation } from "@/foundation/scene/DeleteConfirmDialog";

const countFormatter = new Intl.NumberFormat("en-US");

/** The API omits zero counters, so absent reads as 0. */
export const formatEventCount = (value: number | null | undefined): string =>
  countFormatter.format(value ?? 0);

/** The sink type's label. */
export const logSinkTypeLabel = (
  spec: LogSinkSpec | null | undefined,
  t: TFunction,
): string => t(`log_sinks.types.${spec?.type}`);

/** Deleting asks for the sink's name typed back; there is no force path. */
export const logSinkDeleteConfirmation = (
  sink: LogSink,
  description: string,
): DeleteConfirmation => ({
  description,
  confirmName: sink.metadata.name,
  allowForceDelete: false,
});

/**
 * The list's Destination cell:
 * victorialogs → its URL; s3 → s3://<bucket>/<prefix or default>, plus the
 * endpoint's host when one is set.
 */
export function formatLogSinkDestination(
  spec: LogSinkSpec | null | undefined,
): { primary: string; secondary?: string } {
  switch (spec?.type) {
    case "s3": {
      const s3 = spec.s3;
      const prefix = s3?.key_prefix || S3_DEFAULT_KEY_PREFIX;
      return {
        primary: `s3://${s3?.bucket ?? ""}/${prefix}`,
        secondary: s3?.endpoint ? endpointHost(s3.endpoint) : undefined,
      };
    }
    default:
      return { primary: spec?.victorialogs?.url ?? "" };
  }
}

const endpointHost = (endpoint: string): string => {
  try {
    return new URL(endpoint).host || endpoint;
  } catch {
    return endpoint;
  }
};
