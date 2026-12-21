import { describe, expect, it } from "vitest";
import { formatPermission } from "@/domains/role/lib/format-permission";

const t = ((key: string) => key) as Parameters<typeof formatPermission>[0];

describe("formatPermission", () => {
  it("labels a resource by its page title", () => {
    expect(formatPermission(t, "model:push")).toBe(
      "models.title:permissions.push",
    );
  });

  it("labels group_policy as the policy, not as model access", () => {
    expect(formatPermission(t, "group_policy:read")).toBe(
      "group_policies.permissionTitle:permissions.read",
    );
  });

  it("labels model:invoke as calling models, apart from the registry actions", () => {
    expect(formatPermission(t, "model:invoke")).toBe(
      "permissions.labels.modelInvoke",
    );
  });

  it.each([
    ["dataset:create", "permissions.labels.datasetCreate"],
    ["benchmark:create", "permissions.labels.benchmarkCreate"],
  ])("says what else %s needs", (permission, label) => {
    expect(formatPermission(t, permission)).toBe(label);
  });

  it.each([
    [
      "service_account:create",
      "permissions.resources.service_account:permissions.create",
    ],
    ["billing:manage", "permissions.resources.billing:permissions.manage"],
  ])("labels %s by its group name", (permission, label) => {
    expect(formatPermission(t, permission)).toBe(label);
  });
});
