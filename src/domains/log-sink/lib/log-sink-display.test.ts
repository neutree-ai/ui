import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { makeLogSink } from "@/domains/log-sink/testing/builders";
import {
  formatLogSinkDestination,
  logSinkDeleteConfirmation,
  logSinkTypeLabel,
} from "./log-sink-display";

const t = ((key: string) => key) as TFunction;

describe("logSinkTypeLabel", () => {
  it("labels the sink by its type", () => {
    expect(logSinkTypeLabel({ type: "s3" }, t)).toBe("log_sinks.types.s3");
  });
});

describe("logSinkDeleteConfirmation", () => {
  it("asks for the sink name and offers no force delete", () => {
    expect(
      logSinkDeleteConfirmation(makeLogSink({ name: "audit" }), "gone"),
    ).toEqual({
      description: "gone",
      confirmName: "audit",
      allowForceDelete: false,
    });
  });
});

describe("formatLogSinkDestination", () => {
  it("shows the victorialogs URL", () => {
    expect(
      formatLogSinkDestination({
        type: "victorialogs",
        victorialogs: { url: "https://vl:9428" },
      }),
    ).toEqual({ primary: "https://vl:9428" });
  });

  it("shows the s3 bucket with the default prefix and no host for AWS", () => {
    expect(
      formatLogSinkDestination({
        type: "s3",
        s3: { region: "us-east-1", bucket: "traces", auth: {} },
      }),
    ).toEqual({
      primary: "s3://traces/traces/%Y/%m/%d/",
      secondary: undefined,
    });
  });

  it("shows the s3 prefix and the endpoint host", () => {
    expect(
      formatLogSinkDestination({
        type: "s3",
        s3: {
          endpoint: "http://demo-s3:9000",
          region: "us-east-1",
          bucket: "traces",
          key_prefix: "logs/",
        },
      }),
    ).toEqual({ primary: "s3://traces/logs/", secondary: "demo-s3:9000" });
  });
});
