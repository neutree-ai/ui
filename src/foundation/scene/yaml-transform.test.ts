import { describe, expect, it } from "vitest";
import type {
  ExportOptions,
  ResourceEntity,
  YamlResource,
} from "./yaml-transform";
import {
  kindToResourceType,
  readImportDocuments,
  serializeToYaml,
  transformEntityForExport,
  transformResourceForImport,
} from "./yaml-transform";

// --- Helpers ---

function makeEntity(overrides?: Partial<ResourceEntity>): ResourceEntity {
  return {
    id: "abc-123",
    metadata: {
      name: "my-cluster",
      workspace: "default",
      creation_timestamp: "2024-01-01T00:00:00Z",
      update_timestamp: "2024-01-02T00:00:00Z",
      deletion_timestamp: null,
      labels: { env: "prod" },
      annotations: { note: "test" },
    },
    kind: "Cluster",
    api_version: "v1",
    spec: { replicas: 3 },
    status: { phase: "Running" },
    ...overrides,
  };
}

const ALL_OFF: ExportOptions = {
  removeStatus: false,
  removeIds: false,
  removeTimestamps: false,
  includeCredentials: false,
};

const ALL_ON: ExportOptions = {
  removeStatus: true,
  removeIds: true,
  removeTimestamps: true,
  includeCredentials: false,
};

// --- transformEntityForExport ---

describe("transformEntityForExport", () => {
  it("keeps all fields when no options are enabled", () => {
    const result = transformEntityForExport(makeEntity(), ALL_OFF);

    expect(result.id).toBe("abc-123");
    expect(result.apiVersion).toBe("v1");
    expect(result.kind).toBe("Cluster");
    expect(result.spec).toEqual({ replicas: 3 });
    expect(result.status).toEqual({ phase: "Running" });
    expect(
      (result.metadata as Record<string, unknown>).creation_timestamp,
    ).toBe("2024-01-01T00:00:00Z");
  });

  it("removes status when removeStatus is true", () => {
    const result = transformEntityForExport(makeEntity(), {
      ...ALL_OFF,
      removeStatus: true,
    });

    expect(result.status).toBeUndefined();
    expect(result.spec).toEqual({ replicas: 3 });
  });

  it("removes only the id when removeIds is true", () => {
    const entity = makeEntity();
    const result = transformEntityForExport(entity, {
      ...ALL_OFF,
      removeIds: true,
    });

    expect(result.id).toBeUndefined();
    expect(result.metadata).toEqual(entity.metadata);
  });

  it("removes timestamps when removeTimestamps is true", () => {
    const result = transformEntityForExport(makeEntity(), {
      ...ALL_OFF,
      removeTimestamps: true,
    });

    const metadata = result.metadata as Record<string, unknown>;
    expect(metadata.creation_timestamp).toBeUndefined();
    expect(metadata.update_timestamp).toBeUndefined();
    expect(metadata.deletion_timestamp).toBeUndefined();
    // Other metadata fields preserved
    expect(metadata.name).toBe("my-cluster");
    expect(metadata.workspace).toBe("default");
  });

  it("applies all options together", () => {
    const result = transformEntityForExport(makeEntity(), ALL_ON);

    expect(result.id).toBeUndefined();
    expect(result.status).toBeUndefined();
    const metadata = result.metadata as Record<string, unknown>;
    expect(metadata.name).toBe("my-cluster");
    expect(metadata.creation_timestamp).toBeUndefined();
  });

  it("omits spec when entity has no spec", () => {
    const entity = makeEntity({ spec: undefined });
    const result = transformEntityForExport(entity, ALL_OFF);
    expect(result.spec).toBeUndefined();
  });

  it("omits status when entity has no status even if removeStatus is false", () => {
    const entity = makeEntity({ status: undefined });
    const result = transformEntityForExport(entity, ALL_OFF);
    expect(result.status).toBeUndefined();
  });
});

// --- serializeToYaml ---

describe("serializeToYaml", () => {
  it("serializes a single entity", () => {
    const output = serializeToYaml([{ apiVersion: "v1", kind: "Cluster" }]);
    expect(output).toContain("apiVersion: v1");
    expect(output).toContain("kind: Cluster");
    expect(output).not.toContain("---");
  });

  it("separates multiple entities with ---", () => {
    const output = serializeToYaml([
      { apiVersion: "v1", kind: "Cluster" },
      { apiVersion: "v1", kind: "Endpoint" },
    ]);
    expect(output).toContain("---");
    const parts = output.split("---");
    expect(parts).toHaveLength(2);
    expect(parts[0]).toContain("Cluster");
    expect(parts[1]).toContain("Endpoint");
  });

  it("filters out null and undefined values", () => {
    const output = serializeToYaml([
      { apiVersion: "v1", nullField: null, undefinedField: undefined },
    ]);
    expect(output).not.toContain("nullField");
    expect(output).not.toContain("undefinedField");
  });

  it("returns empty string for empty array", () => {
    expect(serializeToYaml([])).toBe("");
  });
});

// --- kindToResourceType ---

describe("kindToResourceType", () => {
  it("converts simple PascalCase to plural snake_case", () => {
    expect(kindToResourceType("Cluster")).toBe("clusters");
  });

  it("converts compound PascalCase to plural snake_case", () => {
    expect(kindToResourceType("ModelRegistry")).toBe("model_registries");
  });

  it("handles RoleAssignment", () => {
    expect(kindToResourceType("RoleAssignment")).toBe("role_assignments");
  });

  it("handles ImageRegistry", () => {
    expect(kindToResourceType("ImageRegistry")).toBe("image_registries");
  });

  it("handles Endpoint", () => {
    expect(kindToResourceType("Endpoint")).toBe("endpoints");
  });

  it("handles Engine", () => {
    expect(kindToResourceType("Engine")).toBe("engines");
  });

  it("handles ModelCatalog", () => {
    expect(kindToResourceType("ModelCatalog")).toBe("model_catalogs");
  });

  it("handles Workspace", () => {
    expect(kindToResourceType("Workspace")).toBe("workspaces");
  });

  it("handles ApiKey", () => {
    expect(kindToResourceType("ApiKey")).toBe("api_keys");
  });

  it("handles Role", () => {
    expect(kindToResourceType("Role")).toBe("roles");
  });
});

// --- readImportDocuments ---

describe("readImportDocuments", () => {
  it("tells resources from invalid documents, keeping their positions", () => {
    const valid = {
      apiVersion: "v1",
      kind: "Role",
      metadata: { name: "ok" },
    };
    const input = `${JSON.stringify(valid)}
---
apiVersion: v1
metadata:
  name: no-kind
---
# only a comment
---
apiVersion: v1
kind: 12
metadata: {}
---
hello`;

    expect(readImportDocuments(input)).toEqual({
      documents: [
        { position: 1, resource: valid },
        { position: 2, name: "no-kind", invalidFields: ["kind"] },
        { position: 4, invalidFields: ["kind", "metadata.name"] },
        {
          position: 5,
          invalidFields: ["apiVersion", "kind", "metadata.name"],
        },
      ],
    });
  });

  it("reads no documents from empty content", () => {
    expect(readImportDocuments("")).toEqual({ documents: [] });
  });

  it("locates a syntax error in the whole input", () => {
    expect(readImportDocuments("a: 1\n---\nfoo: [1\nbar: 2\n")).toEqual({
      syntaxError: {
        reason: "missed comma between flow collection entries",
        line: 4,
        column: 1,
      },
    });
  });
});

// --- transformResourceForImport ---

describe("transformResourceForImport", () => {
  const resource: YamlResource = {
    apiVersion: "v1",
    kind: "Cluster",
    metadata: {
      name: "my-cluster",
      workspace: "",
      creation_timestamp: "",
      update_timestamp: "",
      deletion_timestamp: null,
      labels: {},
      annotations: {},
    },
    spec: { replicas: 3 },
  };

  it("uses current workspace when resource has no workspace", () => {
    const result = transformResourceForImport(resource, "my-workspace");
    const metadata = result.metadata as Record<string, unknown>;
    expect(metadata.workspace).toBe("my-workspace");
  });

  it("preserves resource workspace when present", () => {
    const resourceWithWs: YamlResource = {
      ...resource,
      metadata: { ...resource.metadata, workspace: "from-yaml" },
    };
    const result = transformResourceForImport(resourceWithWs, "current-ws");
    const metadata = result.metadata as Record<string, unknown>;
    expect(metadata.workspace).toBe("from-yaml");
  });

  it("defaults labels to empty object", () => {
    const noLabels: YamlResource = {
      ...resource,
      metadata: {
        ...resource.metadata,
        labels: undefined as unknown as Record<string, string>,
      },
    };
    const result = transformResourceForImport(noLabels, "ws");
    const metadata = result.metadata as Record<string, unknown>;
    expect(metadata.labels).toEqual({});
  });

  it("converts apiVersion to api_version", () => {
    const result = transformResourceForImport(resource, "ws");
    expect(result.api_version).toBe("v1");
    expect(result.apiVersion).toBeUndefined();
  });

  it("preserves spec", () => {
    const result = transformResourceForImport(resource, "ws");
    expect(result.spec).toEqual({ replicas: 3 });
  });
});
