import type { InboxEntry } from "@/domains/model-registry/lib/model-registries";
import type { ModelRegistry } from "@/domains/model-registry/types";
import {
  registryIsDisabled,
  registryIsUnreachable,
} from "@/foundation/model-reference/model-registry-availability";
import {
  RegistryModelError,
  type RegistryProblem,
} from "@/foundation/model-reference/registry-models";
import type { ModelReference } from "@/foundation/types/model-types";

/**
 * Rules for importing model directories from a registry's NFS inbox
 * (`<root>/inbox/<dir>`), shown and validated by `InboxImportDialog`.
 */

/**
 * Whether the registry has an inbox at all. This is the server's own gate for
 * the inbox routes (a BentoML registry whose URL has the `nfs` scheme), so it
 * reads the type and URL rather than `visibility`: a private registry on
 * `file://` has no inbox.
 */
export function registryHasInbox(registry: ModelRegistry): boolean {
  return (
    registry.spec?.type === "bentoml" &&
    /^nfs:\/\//i.test(registry.spec.url ?? "")
  );
}

export type InboxEntryPoint =
  | { kind: "hidden" }
  /** The registry itself is down or going away; its own notice says why. */
  | { kind: "registryUnavailable" }
  /** The control plane could not prepare `inbox/`; `message` is its reason. */
  | { kind: "inboxUnavailable"; message?: string }
  | { kind: "available" };

/** What the registry page offers for an inbox import. `canPush` is the
 * user's `model:push` in the registry's workspace, undefined while checked. */
export function inboxEntryPoint(
  registry: ModelRegistry,
  canPush: boolean | undefined,
): InboxEntryPoint {
  if (!registryHasInbox(registry) || canPush !== true) {
    return { kind: "hidden" };
  }

  if (registryIsDisabled(registry) || registryIsUnreachable(registry)) {
    return { kind: "registryUnavailable" };
  }

  const inbox = registry.status?.inbox;

  if (inbox && !inbox.ready) {
    return { kind: "inboxUnavailable", message: inbox.message || undefined };
  }

  return { kind: "available" };
}

/** Where the inbox and the recommended staging directory are, on the export
 * the registry URL names. */
export function inboxPaths(registryUrl: string) {
  const root = registryUrl.trim().replace(/\/+$/, "");

  return { inbox: `${root}/inbox/`, incoming: `${root}/inbox/.incoming/` };
}

const CHECK_TIMEOUT = "check_timeout";
const TEMP_FILES = "temp_files";

type InboxRowView = {
  /** False when the listing timed out before this directory was checked. */
  checked: boolean;
  /** Problems that block the import. `check_timeout` is not one of them: it
   * says nothing about the model. */
  errors: RegistryProblem[];
  warnings: RegistryProblem[];
  /** The `temp_files` warning, kept apart because it means the copy may still
   * be running, and GGUF and `.bin` have no truncation check to catch that. */
  tempFiles: RegistryProblem | null;
  claimable: boolean;
  canImport: boolean;
};

export function inboxRowView(entry: InboxEntry): InboxRowView {
  const problems = entry.problems ?? [];
  const checked = !problems.some((p) => p.code === CHECK_TIMEOUT);
  const errors = problems.filter(
    (p) => p.severity === "error" && p.code !== CHECK_TIMEOUT,
  );
  const warnings = problems.filter(
    (p) => p.severity !== "error" && p.code !== TEMP_FILES,
  );
  const tempFiles = problems.find((p) => p.code === TEMP_FILES) ?? null;

  return {
    checked,
    errors: checked ? errors : [],
    warnings: checked ? warnings : [],
    tempFiles: checked ? tempFiles : null,
    claimable: entry.claimable,
    canImport: checked && errors.length === 0 && entry.claimable,
  };
}

const KNOWN_PROBLEMS = new Set([
  "empty",
  "symlink",
  "hf_cache_layout",
  "config_invalid",
  "index_invalid",
  "shard_missing",
  "shard_truncated",
  "shard_invalid",
  "gguf_split_missing",
  "model_yaml_invalid",
  "unreadable",
  "temp_files",
  "no_known_weights",
  "config_missing",
  "tokenizer_missing",
]);

/** The translation key naming a problem, or null for a code this client does
 * not know, whose server message is shown instead. */
export function inboxProblemLabelKey(code: string): string | null {
  return KNOWN_PROBLEMS.has(code)
    ? `model_registries.inbox.problems.${code}`
    : null;
}

// The file a problem code is about by definition, so its path says nothing new.
const INHERENT_PATHS: Record<string, string> = {
  config_invalid: "config.json",
  config_missing: "config.json",
  model_yaml_invalid: "model.yaml",
  hf_cache_layout: "snapshots",
};

/**
 * The path to show after a problem's text, or null when it adds nothing:
 * the shown text (localized label, or the server message for an unknown
 * code) already names it or its base name, or it is the file the code is
 * inherently about.
 */
export function inboxProblemPath(
  problem: RegistryProblem,
  shownText: string,
): string | null {
  const path = problem.path?.trim();

  if (!path) return null;

  const base = path.replace(/\/+$/, "").split("/").pop() ?? path;

  if (INHERENT_PATHS[problem.code] === path) return null;
  if (shownText.includes(path) || (base && shownText.includes(base))) {
    return null;
  }

  return path;
}

const KNOWN_FORMATS = new Set(["safetensors", "gguf", "bin", "unknown"]);

/** The translation key naming a model format, or null to show the raw value. */
export function inboxFormatLabelKey(format: string): string | null {
  return KNOWN_FORMATS.has(format)
    ? `model_registries.inbox.formats.${format}`
    : null;
}

/** The model name an import starts with. The server lowercases names, so the
 * field shows what will be stored. */
export const defaultImportName = (dir: string) => dir.toLowerCase();

// Mirrors api/v1 ValidateResourceName, which the server applies to the
// lowercased name.
const MODEL_NAME_PATTERN = /^[a-z0-9](?:[a-z0-9._-]{0,61}[a-z0-9])?$/;
const MODEL_NAME_MAX = 63;

/** Why a model name would be refused, as a translation key, or null. */
export function importNameError(name: string): string | null {
  if (name !== name.trim())
    return "model_registries.inbox.validation.whitespace";
  if (!name) return "model_registries.inbox.validation.nameRequired";

  const lower = name.toLowerCase();

  if ([...lower].length > MODEL_NAME_MAX) {
    return "model_registries.inbox.validation.nameTooLong";
  }
  if (!MODEL_NAME_PATTERN.test(lower)) {
    return "model_registries.inbox.validation.nameInvalid";
  }

  return null;
}

/** Why a version would be refused, as a translation key, or null. Empty is
 * allowed: the server generates one. Mirrors api/v1 ValidateModelVersion. */
export function importVersionError(version: string): string | null {
  if (!version) return null;
  if (version !== version.trim()) {
    return "model_registries.inbox.validation.whitespace";
  }

  const lower = version.toLowerCase();

  if (lower === "latest")
    return "model_registries.inbox.validation.versionLatest";
  if (/[/\\]/.test(lower) || lower.includes("..") || lower === ".") {
    return "model_registries.inbox.validation.versionPath";
  }
  if (lower.includes(":"))
    return "model_registries.inbox.validation.versionColon";

  return null;
}

/** The request for an import, or null while a field would be refused. */
export function importRequest(
  name: string,
  version: string,
  force = false,
): { name: string; version?: string; force?: boolean } | null {
  if (importNameError(name) || importVersionError(version)) return null;

  return {
    name,
    ...(version ? { version } : {}),
    ...(force ? { force: true } : {}),
  };
}

export type InboxFailureKind =
  | "already_exists"
  | "in_use"
  | "import_in_progress"
  | "check_failed"
  | "storage_permission_denied"
  | "unavailable"
  | "not_found"
  | "not_supported"
  | "other";

export type InboxFailure = {
  kind: InboxFailureKind;
  /** The server's own message, for the detail line. */
  detail: string;
  problems: RegistryProblem[];
  references: ModelReference[];
};

const FAILURE_KINDS: ReadonlySet<string> = new Set<InboxFailureKind>([
  "already_exists",
  "in_use",
  "import_in_progress",
  "check_failed",
  "storage_permission_denied",
  "unavailable",
  "not_found",
  "not_supported",
]);

/** Reads a failed inbox call by the reason the server names. */
export function inboxFailure(error: unknown): InboxFailure {
  if (!(error instanceof RegistryModelError)) {
    return {
      kind: "other",
      detail: error instanceof Error ? error.message : String(error),
      problems: [],
      references: [],
    };
  }

  const reason = error.reason ?? "";

  return {
    kind: FAILURE_KINDS.has(reason) ? (reason as InboxFailureKind) : "other",
    detail: error.message,
    problems: (error.body.problems ?? []).filter((p) => p.severity === "error"),
    references: error.body.references ?? [],
  };
}

/** The translation key summarising a failure. */
export const inboxFailureKey = (kind: InboxFailureKind) =>
  `model_registries.inbox.failures.${kind}`;
