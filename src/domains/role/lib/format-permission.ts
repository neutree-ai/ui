import type { useTranslation } from "react-i18next";
import { getResourcePlural } from "@/foundation/type/plural";

type Translate = ReturnType<typeof useTranslation>["t"];

// Resources whose page title reads wrong as a permission label: "Model access:
// Read" sounds like calling models, not reading the policy.
const RESOURCE_LABEL_KEYS: Record<string, string> = {
  billing: "permissions.resources.billing",
  group_policy: "group_policies.permissionTitle",
  service_account: "permissions.resources.service_account",
  team_usage: "permissions.resources.team_usage",
};

// Permissions whose resource:action reading is not enough. model:invoke sits
// next to the model registry actions but means calling models. The create
// permissions of datasets and benchmarks name what else they need but do not
// select it: reading logs is sensitive, and calling a model costs money.
const PERMISSION_LABEL_KEYS: Record<string, string> = {
  "benchmark:create": "permissions.labels.benchmarkCreate",
  "dataset:create": "permissions.labels.datasetCreate",
  "model:invoke": "permissions.labels.modelInvoke",
};

/** "model" → "Models": the resource name in permission labels. */
export const formatResource = (t: Translate, resource: string) =>
  t(RESOURCE_LABEL_KEYS[resource] ?? `${getResourcePlural(resource)}.title`);

/** "model:push" → "Models:Push" (system permissions have their own labels) */
export const formatPermission = (t: Translate, permission: string) => {
  const labelKey = PERMISSION_LABEL_KEYS[permission];
  if (labelKey) return t(labelKey);
  const [resource, action] = permission.split(":");
  if (resource === "system") {
    return t(`permissions.${resource}_${action}`);
  }
  return `${formatResource(t, resource)}:${t(`permissions.${action}`)}`;
};
