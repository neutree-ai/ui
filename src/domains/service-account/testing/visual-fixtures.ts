import type {
  ServiceAccount,
  TeamApplicationPermissions,
} from "@/domains/service-account/types";
import { fixtureMetadata } from "@/foundation/testing/visual-fixtures";

// The research Team of the organization fixtures.
const RESEARCH_TEAM_ID = 11;

/** An enabled application with a description. */
export const reportBot: ServiceAccount = {
  id: "00000000-0000-4000-8000-000000000301",
  api_version: "v1",
  kind: "ServiceAccount",
  metadata: fixtureMetadata("report-bot", { display_name: "Report Bot" }),
  spec: { description: "Nightly usage reports", disabled: false },
  team_id: RESEARCH_TEAM_ID,
  created_by: null,
};

/** A disabled application without a display name: it takes no new keys. */
export const disabledApp: ServiceAccount = {
  id: "00000000-0000-4000-8000-000000000302",
  api_version: "v1",
  kind: "ServiceAccount",
  metadata: fixtureMetadata("legacy-sync"),
  spec: { description: null, disabled: true },
  team_id: RESEARCH_TEAM_ID,
  created_by: null,
};

/** The default application permissions in force for a Team. */
export const defaultAppPermissions: TeamApplicationPermissions = {
  roles: ["workspace-user"],
  workspaces: null,
  is_default: true,
};

/**
 * A Team's own application permissions, in a list of workspaces: a role that
 * manages access and a workspace being deleted were granted before.
 */
export const storedAppPermissions: TeamApplicationPermissions = {
  roles: ["model-invoker", "access-manager"],
  workspaces: ["staging", "archive"],
  is_default: false,
};

/** A Team's own application permissions that grant nothing. */
export const emptyAppPermissions: TeamApplicationPermissions = {
  roles: [],
  workspaces: [],
  is_default: false,
};
