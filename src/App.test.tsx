import { matchResourceFromRoute } from "@refinedev/core";
import { describe, expect, it } from "vitest";
import { resources } from "./App";

describe("Log Forwarding resource", () => {
  it.each([
    ["/log-forwarding", "list"],
    ["/log-forwarding/create", "create"],
    ["/log-forwarding/edit/3", "edit"],
    ["/log-forwarding/show/3", "show"],
  ])("resolves %s to the log_sinks %s page", (path, action) => {
    const match = matchResourceFromRoute(path, resources);
    expect(match.resource?.name).toBe("log_sinks");
    expect(match.action).toBe(action);
  });

  it("leaves the Access Log page itself to ai_traces", () => {
    const match = matchResourceFromRoute("/default/ai-traces", resources);
    expect(match.resource?.name).toBe("ai_traces");
  });
});

describe("Alerting resources", () => {
  it.each([
    ["alerts", "workspace"],
    ["alert_rules", "global"],
    ["alert_receivers", "global"],
  ])("%s is checked in the menu in scope %s", (name, scope) => {
    const resource = resources.find((r) => r.name === name);
    expect(resource?.meta?.permissionScope).toBe(scope);
  });
});

describe("Model service resources", () => {
  it.each([
    ["datasets", "dataset:read"],
    ["benchmarks", "benchmark:read"],
  ])(
    "lists %s in the menu only with %s in the workspace",
    (name, permission) => {
      const resource = resources.find((r) => r.name === name);
      expect(resource?.meta).toMatchObject({
        requiredPermission: permission,
        permissionScope: "workspace",
      });
    },
  );
});
