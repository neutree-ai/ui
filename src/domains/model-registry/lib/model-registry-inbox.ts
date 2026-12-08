import type { InboxEntry } from "@/domains/model-registry/lib/model-registries";
import type { ModelRegistry } from "@/domains/model-registry/types";
import {
  registryIsDisabled,
  registryIsUnreachable,
} from "@/foundation/model-reference/model-registry-availability";
import {
  RegistryModelError,
  type RegistryModelErrorReason,
  type RegistryProblem,
} from "@/foundation/model-reference/registry-models";
import { isNfsProtocol } from "@/foundation/role/validate";
import { getErrorMessage } from "@/foundation/scene/error-message";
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
    registry.spec?.type === "bentoml" && isNfsProtocol(registry.spec.url ?? "")
  );
}

/** `message` is the control plane's reason for not preparing `inbox/`. */
export type InboxEntryPoint =
  | { kind: "hidden" }
  | { kind: "registryUnavailable" }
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

/** Where the inbox is, on the export the registry URL names. */
export function inboxPath(registryUrl: string): string {
  return `${registryUrl.trim().replace(/\/+$/, "")}/inbox/`;
}

const CHECK_TIMEOUT = "check_timeout";
const TEMP_FILES = "temp_files";

export type InboxRowView = {
  /** False when the listing timed out before this directory was checked. */
  checked: boolean;
  /** Problems that block the import. `check_timeout` is not one of them: it
   * says nothing about the model. */
  errors: RegistryProblem[];
  warnings: RegistryProblem[];
  /** The `temp_files` warning, kept apart because it means the copy may still
   * be running, and GGUF and `.bin` have no truncation check to catch that. */
  tempFiles: RegistryProblem | null;
  /** The server cannot move the directory (`claimable=false`). */
  unclaimable: boolean;
  canImport: boolean;
  /** Importable with nothing to point out. */
  clean: boolean;
};

export function inboxRowView(entry: InboxEntry): InboxRowView {
  const problems = entry.problems ?? [];

  if (problems.some((p) => p.code === CHECK_TIMEOUT)) {
    return {
      checked: false,
      errors: [],
      warnings: [],
      tempFiles: null,
      unclaimable: !entry.claimable,
      canImport: false,
      clean: false,
    };
  }

  const errors = problems.filter((p) => p.severity === "error");
  const warnings = problems.filter(
    (p) => p.severity !== "error" && p.code !== TEMP_FILES,
  );

  const tempFiles = problems.find((p) => p.code === TEMP_FILES) ?? null;
  const canImport = errors.length === 0 && entry.claimable;

  return {
    checked: true,
    errors,
    warnings,
    tempFiles,
    unclaimable: !entry.claimable,
    canImport,
    clean: canImport && warnings.length === 0 && !tempFiles,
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

/** A problem in the user's language where the code is known, else the
 * server's message. */
export function inboxProblemText(
  problem: RegistryProblem,
  t: (key: string) => string,
): string {
  return KNOWN_PROBLEMS.has(problem.code)
    ? t(`model_registries.inbox.problems.${problem.code}`)
    : problem.message;
}

/** The file a problem points at, or null when the server named none. */
export function inboxProblemPath(problem: RegistryProblem): string | null {
  return problem.path?.trim() || null;
}

const KNOWN_FORMATS = new Set(["safetensors", "gguf", "bin", "unknown"]);

/** A model format in the user's language where known, else the raw value. */
export function inboxFormatLabel(
  format: string,
  t: (key: string) => string,
): string {
  return KNOWN_FORMATS.has(format)
    ? t(`model_registries.inbox.formats.${format}`)
    : format;
}

/** The model name an import starts with: the directory name, lowercased as
 * the server stores it. */
export function defaultImportName(entry: InboxEntry): string {
  return entry.name.toLowerCase();
}

/** The `<name>:<version>` the import will create, lowercased as the server
 * stores it; `autoLabel` stands in for a version the server will generate. */
export function importTag(
  name: string,
  version: string,
  autoLabel: string,
): string {
  return `${name.toLowerCase()}:${version.toLowerCase() || autoLabel}`;
}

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

type InboxFailureKind =
  | Exclude<RegistryModelErrorReason, "registry_unauthorized" | "rate_limited">
  | "other";

// Typed over every reason, so a reason added to the API fails to compile here.
export const FAILURE_KINDS: Record<RegistryModelErrorReason, InboxFailureKind> =
  {
    already_exists: "already_exists",
    in_use: "in_use",
    import_in_progress: "import_in_progress",
    check_failed: "check_failed",
    storage_permission_denied: "storage_permission_denied",
    unavailable: "unavailable",
    not_found: "not_found",
    not_supported: "not_supported",
    invalid_argument: "invalid_argument",
    registry_unauthorized: "other",
    rate_limited: "other",
  };

export type InboxFailure = {
  kind: InboxFailureKind;
  /** The server's own message, for the detail line. */
  detail: string;
  problems: RegistryProblem[];
  references: ModelReference[];
};

/** Reads a failed inbox call by the reason the server names. */
export function inboxFailure(error: unknown): InboxFailure {
  if (!(error instanceof RegistryModelError)) {
    return {
      kind: "other",
      detail: getErrorMessage(error, String(error)),
      problems: [],
      references: [],
    };
  }

  return {
    kind: (error.reason && FAILURE_KINDS[error.reason]) || "other",
    detail: error.message,
    problems: (error.body.problems ?? []).filter((p) => p.severity === "error"),
    references: error.body.references ?? [],
  };
}

type InboxFailureView = {
  tone: "warning" | "destructive";
  /** An existing version may be replaced by resending with `force`. */
  offersOverwrite: boolean;
  /** Point to the export permissions described in the registry's edit form. */
  showsExportHint: boolean;
};

/** How a failure is presented, by its kind. */
export function inboxFailureView(kind: InboxFailureKind): InboxFailureView {
  return {
    tone: kind === "already_exists" ? "warning" : "destructive",
    offersOverwrite: kind === "already_exists",
    showsExportHint: kind === "storage_permission_denied",
  };
}

/** The translation key summarising a failure. */
export const inboxFailureKey = (kind: InboxFailureKind) =>
  `model_registries.inbox.failures.${kind}`;
