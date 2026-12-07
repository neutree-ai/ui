import type { InboxEntry } from "@/domains/model-registry/lib/model-registries";
import type { ModelRegistry } from "@/domains/model-registry/types";

/** A checked, importable inbox directory named "qwen3". */
export function makeInboxEntry(
  overrides: Partial<InboxEntry> = {},
): InboxEntry {
  return {
    name: "qwen3",
    size_bytes: 1024,
    file_count: 3,
    format: "safetensors",
    ready: true,
    claimable: true,
    problems: [],
    ...overrides,
  };
}

type RegistryOverrides = {
  type?: string;
  url?: string;
  phase?: string;
  deleted?: boolean;
  inbox?: { ready: boolean; message?: string };
};

/** A connected BentoML registry "nfs" on an NFS export, which has an inbox. */
export function makeNfsRegistry({
  type = "bentoml",
  url = "nfs://10.0.0.1:/srv/models",
  phase = "Connected",
  deleted = false,
  inbox,
}: RegistryOverrides = {}): ModelRegistry {
  return {
    metadata: {
      name: "nfs",
      workspace: "default",
      deletion_timestamp: deleted ? "2026-01-02T00:00:00Z" : undefined,
    },
    spec: { type, url },
    status: { phase, inbox },
  } as unknown as ModelRegistry;
}
