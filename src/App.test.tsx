import { matchResourceFromRoute } from "@refinedev/core";
import { describe, expect, it } from "vitest";
import { resources } from "./App";
import enUS from "./locales/en-US.json";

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

describe("Menu", () => {
  const entriesOf = (parent: string) =>
    resources
      .filter((r) => r.meta?.parent === parent && !r.meta?.hide)
      .map((r) => r.name);

  it("has these groups and entries, in this order", () => {
    const top = resources.filter((r) => !r.meta?.parent).map((r) => r.name);
    expect(top.map((name) => [name, entriesOf(name)])).toEqual([
      ["dashboard", []],
      ["infrastructure", ["clusters", "image_registries"]],
      [
        "model_service",
        ["model_registries", "model_catalogs", "engines", "endpoints"],
      ],
      ["evaluation", ["benchmarks", "datasets"]],
      ["model_gateway", ["external_endpoints", "api_keys"]],
      ["observability", ["ai_traces", "model_usage", "billing_cost", "alerts"]],
      [
        "access_control",
        [
          "workspaces",
          "user_profiles",
          "organization",
          "roles",
          "role_assignments",
          "identity_sources",
        ],
      ],
      ["settings", ["oem_configs", "license"]],
    ]);
  });

  it.each([
    ["log_sinks", "ai_traces"],
    ["billing_prices", "billing_cost"],
    ["alert_rules", "alerts"],
    ["alert_receivers", "alerts"],
  ])("opens %s from the page of %s, not the menu", (name, parent) => {
    const resource = resources.find((r) => r.name === name);
    expect(resource?.meta).toMatchObject({ parent, hide: true });
  });

  it("has a title for every group", () => {
    const groups = resources.filter((r) => !r.list).map((r) => r.name);
    const titles = enUS as unknown as Record<string, { title?: string }>;
    expect(groups.filter((name) => !titles[name]?.title)).toEqual([]);
  });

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
