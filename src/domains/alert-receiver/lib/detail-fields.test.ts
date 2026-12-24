import { describe, expect, it } from "vitest";
import { makeReceiver } from "@/domains/alert-receiver/testing/builders";
import { fieldValue } from "@/foundation/testing/detail-fields";
import {
  alertReceiverRoutingFields,
  alertReceiverWebhookFields,
} from "./detail-fields";

describe("alert receiver detail fields", () => {
  it.each([
    { timeout: 30, text: "alert_receivers.values.seconds:30" },
    { timeout: null, text: "alert_receivers.values.secondsDefault:10" },
  ])("timeout $timeout reads as $text", ({ timeout, text }) => {
    const receiver = makeReceiver({
      webhook: { url: "https://h", timeout_seconds: timeout },
    });

    expect(fieldValue(alertReceiverWebhookFields, "timeout", receiver)).toBe(
      text,
    );
  });

  it.each([
    {
      webhook: { url: "https://h" },
      skip: false,
      ca: "common.tls.notSet",
    },
    {
      webhook: {
        url: "https://h",
        ca_cert: "-----BEGIN CERTIFICATE-----",
        insecure_skip_verify: true,
      },
      skip: true,
      ca: "common.tls.set",
    },
  ])(
    "reads TLS settings $webhook as skip $skip and CA $ca",
    ({ webhook, skip, ca }) => {
      const receiver = makeReceiver({ webhook });

      expect(
        fieldValue(alertReceiverWebhookFields, "insecureSkipVerify", receiver),
      ).toBe(skip);
      expect(fieldValue(alertReceiverWebhookFields, "caCert", receiver)).toBe(
        ca,
      );
    },
  );

  it("names the matched workspace and the other labels", () => {
    const receiver = makeReceiver();

    expect(fieldValue(alertReceiverRoutingFields, "workspace", receiver)).toBe(
      "team-a",
    );
    expect(fieldValue(alertReceiverRoutingFields, "receives", receiver)).toBe(
      "alert_receivers.values.receivesWorkspace:team-a",
    );
    expect(
      fieldValue(alertReceiverRoutingFields, "matchLabels", receiver),
    ).toEqual({ severity: "critical" });
  });

  it("reads a receiver without labels as every workspace and any label", () => {
    const receiver = makeReceiver({ match_labels: null });

    expect(fieldValue(alertReceiverRoutingFields, "workspace", receiver)).toBe(
      "alert_receivers.values.allWorkspaces",
    );
    expect(fieldValue(alertReceiverRoutingFields, "receives", receiver)).toBe(
      "alert_receivers.values.receivesAll",
    );
    expect(
      fieldValue(alertReceiverRoutingFields, "matchLabels", receiver),
    ).toBe("alert_receivers.values.matchAny");
  });
});
