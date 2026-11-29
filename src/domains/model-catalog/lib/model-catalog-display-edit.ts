import type { ModelCatalog } from "../types";

/**
 * The identity the edit page shows, links to and scopes its pickers by: the
 * catalog name and its workspace, empty for a catalog without one.
 */
export const catalogEditIdentity = (record: ModelCatalog) => ({
  name: record.metadata.name,
  workspace: record.metadata.workspace ?? "",
});
