import type {
  UploadFileStatus,
  UploadManifestFile,
  UploadSession,
} from "@/domains/model-registry/lib/model-uploads";
import { UploadRequestError } from "@/domains/model-registry/lib/model-uploads";
import type { ModelRegistry } from "@/domains/model-registry/types";
import {
  registryIsDisabled,
  registryIsUnreachable,
} from "@/foundation/model-reference/model-registry-availability";
import type { RegistryProblem } from "@/foundation/model-reference/registry-models";
import type { ModelReference } from "@/foundation/types/model-types";

/**
 * Rules for uploading a model directory from the browser, shown by
 * `ModelUploadDialog` and run by `ModelUploadTask`.
 */

/** Mirrors the server's own gate for the upload routes: a BentoML registry on
 * `file://` or `nfs://`. */
export function registryAcceptsUploads(registry: ModelRegistry): boolean {
  return (
    registry.spec?.type === "bentoml" &&
    /^(nfs|file):\/\//i.test((registry.spec.url ?? "").trim())
  );
}

export type UploadEntryPoint =
  | { kind: "hidden" }
  | { kind: "registryUnavailable" }
  | { kind: "available" };

/** What the registry page offers for an upload. `canPush` is the user's
 * `model:push` in the registry's workspace, undefined while checked. */
export function uploadEntryPoint(
  registry: ModelRegistry,
  canPush: boolean | undefined,
): UploadEntryPoint {
  if (!registryAcceptsUploads(registry) || canPush !== true) {
    return { kind: "hidden" };
  }

  if (registryIsDisabled(registry) || registryIsUnreachable(registry)) {
    return { kind: "registryUnavailable" };
  }

  return { kind: "available" };
}

/** The server's limit on files in one session. */
const MAX_UPLOAD_FILES = 10000;
const MAX_PATH_LENGTH = 1024;
/** Top-level directories the server refuses: `.neutree/` holds the checksums
 * it writes and `.cache/` is a download tool's cache, which publishing drops. */
const RESERVED_DIRS = [".neutree", ".cache"];

/** A picked file and the path it is uploaded as. */
export type PickedFile = { path: string; file: File };

export type PickedDirectory = {
  /** The directory the user picked, which names the model by default. */
  root: string;
  files: PickedFile[];
  /** Files under `.neutree/` or `.cache/`, left out of the upload. */
  skipped: string[];
  totalBytes: number;
};

/** Reads a directory picked with `webkitdirectory`, whose files carry paths
 * relative to the picked directory's parent (`<root>/<path>`). */
export function readPickedDirectory(
  files: ArrayLike<File>,
): PickedDirectory | null {
  const picked: PickedFile[] = [];
  const skipped: string[] = [];
  let root = "";
  let totalBytes = 0;

  for (const file of Array.from(files)) {
    const relative = file.webkitRelativePath || file.name;
    const slash = relative.indexOf("/");
    const path = slash >= 0 ? relative.slice(slash + 1) : relative;

    root ||= slash >= 0 ? relative.slice(0, slash) : "";

    if (RESERVED_DIRS.includes(path.split("/")[0])) {
      skipped.push(path);
      continue;
    }

    picked.push({ path, file });
    totalBytes += file.size;
  }

  if (!picked.length && !skipped.length) return null;

  picked.sort((a, b) => a.path.localeCompare(b.path));

  return { root, files: picked, skipped, totalBytes };
}

/** Why the picked directory cannot be uploaded, as a translation key, or null. */
export function pickedDirectoryError(dir: PickedDirectory): string | null {
  if (!dir.files.length) return "model_registries.upload.validation.empty";
  if (dir.files.length > MAX_UPLOAD_FILES) {
    return "model_registries.upload.validation.tooManyFiles";
  }
  if (dir.files.some((f) => f.path.length > MAX_PATH_LENGTH)) {
    return "model_registries.upload.validation.pathTooLong";
  }

  return null;
}

export function manifestOf(dir: PickedDirectory): UploadManifestFile[] {
  return dir.files.map(({ path, file }) => ({ path, size: file.size }));
}

/**
 * Matches a re-picked directory to an unfinished session's files, by path and
 * size: the server only knows sizes, so this is all that can be compared.
 * Returns the files in manifest order, or the paths that do not match.
 */
export function matchSessionFiles(
  session: Pick<UploadSession, "files">,
  dir: PickedDirectory,
): { files: File[] } | { mismatched: string[] } {
  const byPath = new Map(dir.files.map((f) => [f.path, f.file]));
  const files: File[] = [];
  const mismatched: string[] = [];

  for (const entry of session.files) {
    const file = byPath.get(entry.path);

    if (!file || file.size !== entry.size) {
      mismatched.push(entry.path);
    } else {
      files.push(file);
    }
    byPath.delete(entry.path);
  }

  mismatched.push(...byPath.keys());

  return mismatched.length ? { mismatched } : { files };
}

/** What a worker does with one file, from the session's status. */
export type FilePlan = "create" | "resume" | "done";

export function planFile(status: UploadFileStatus): FilePlan {
  if (status.complete) return "done";
  return status.created ? "resume" : "create";
}

/**
 * Bytes per PATCH. A whole file in one request has the best throughput, but a
 * proxy that buffers request bodies, or times out a request, then loses or
 * refuses the whole file; 256 MiB keeps the per-request overhead near 1% and
 * lines up with the server's hash checkpoints.
 */
export const UPLOAD_CHUNK_BYTES = 256 * 1024 * 1024;

/** Files uploaded at the same time; the server's throughput tests put the
 * knee between 2 and 4 parallel files. */
export const UPLOAD_CONCURRENCY = 3;

/**
 * Seconds to wait before each retry of a file request that failed without
 * making progress, about two minutes in all. That rides out a replica that
 * shuts down or crashes: its file locks are taken over within the server's
 * 20-second lock wait. Any progress resets the count.
 */
export const RETRY_DELAYS_S = [1, 3, 5, 10, 20, 30, 30, 30];

/** How a failed request is handled. */
type RequestFailure =
  /** Try again after a delay, then ask the server where the file stands. */
  | "retry"
  /** Ask the server where the file stands at once (offset moved, or the file
   * already exists). */
  | "resync"
  /** The session is locked: another client or tab is completing or
   * deleting it, or a lock left by a replica that went away has not expired.
   * The session's status tells which. */
  | "busy"
  /** The session was published meanwhile. */
  | "completed"
  /** The session no longer exists. */
  | "gone"
  /** The server already runs as many file transfers as it takes; try again
   * after its `Retry-After`. Not a failure, so it does not use the retries. */
  | "wait"
  /** Nothing the client can retry. */
  | "fatal";

export function classifyFailure(err: unknown): RequestFailure {
  if (!(err instanceof UploadRequestError)) return "fatal";

  switch (err.reason) {
    case "ERR_UPLOAD_EXISTS":
    case "ERR_MISMATCHED_OFFSET":
    case "ERR_UPLOAD_INTERRUPTED":
      return "resync";
    case "upload_busy":
      return "busy";
    case "upload_completed":
      return "completed";
    case "too_many_uploads":
      return "wait";
    case "not_found":
      return "gone";
    case "ERR_LOCK_TIMEOUT":
    case "ERR_READ_TIMEOUT":
    // The replica is shutting down; another one takes the request.
    case "ERR_SERVER_SHUTDOWN":
    case "unavailable":
    // Sessions created by older servers: a file created through one replica
    // can be missing for a while on another that reads NFS through a stale
    // cache.
    case "ERR_UPLOAD_NOT_FOUND":
      return "retry";
  }

  if (err.status === 0 || err.status === 408 || err.status === 429) {
    return "retry";
  }
  if (err.status >= 500 && err.reason !== "storage_permission_denied") {
    return "retry";
  }

  return "fatal";
}

/** The reasons an upload stops, each with its own message. */
export type UploadFailureKind =
  | "already_exists"
  | "in_use"
  | "invalid_argument"
  | "not_supported"
  | "check_failed"
  | "complete_interrupted"
  | "complete_failed"
  | "storage_permission_denied"
  | "unavailable"
  | "gone"
  | "too_large"
  | "forbidden"
  | "network"
  | "other";

export type UploadFailure = {
  kind: UploadFailureKind;
  /** The server's own message, for the detail line. */
  detail: string;
  problems: RegistryProblem[];
  references: ModelReference[];
};

const KNOWN_REASONS = new Set<UploadFailureKind>([
  "already_exists",
  "in_use",
  "invalid_argument",
  "not_supported",
  "check_failed",
  "complete_interrupted",
  "complete_failed",
  "storage_permission_denied",
  "unavailable",
]);

function kindOfReason(reason: string | undefined): UploadFailureKind | null {
  return reason && KNOWN_REASONS.has(reason as UploadFailureKind)
    ? (reason as UploadFailureKind)
    : null;
}

/** Reads a failed upload request by the reason the server names. */
export function uploadFailure(err: unknown): UploadFailure {
  if (!(err instanceof UploadRequestError)) {
    return {
      kind: "other",
      detail: err instanceof Error ? err.message : String(err),
      problems: [],
      references: [],
    };
  }

  const known = kindOfReason(err.reason);
  let kind: UploadFailureKind = known ?? "other";

  if (!known) {
    if (err.reason === "not_found" || err.status === 404) kind = "gone";
    else if (err.status === 413) kind = "too_large";
    else if (err.status === 401 || err.status === 403) kind = "forbidden";
    else if (err.status === 0) kind = "network";
  }

  return {
    kind,
    detail: err.message,
    problems: err.problems.filter((p) => p.severity === "error"),
    references: err.references,
  };
}

/** The failure a session records for its last complete. */
export function sessionFailure(session: UploadSession): UploadFailure {
  const error = session.error;

  return {
    kind: kindOfReason(error?.reason) ?? "complete_failed",
    detail: error?.message ?? "",
    problems: (error?.problems ?? []).filter((p) => p.severity === "error"),
    references: [],
  };
}

type UploadFailureView = {
  tone: "warning" | "destructive";
  /** An existing version may be replaced by sending again with `force`. */
  offersOverwrite: boolean;
  /** Completing again can succeed: the files are all there. */
  offersCompleteAgain: boolean;
};

export function uploadFailureView(
  kind: UploadFailureKind,
  stage: "create" | "upload" | "complete" | "cancel",
): UploadFailureView {
  return {
    tone: kind === "already_exists" ? "warning" : "destructive",
    offersOverwrite: kind === "already_exists",
    offersCompleteAgain:
      stage === "complete" &&
      !["already_exists", "in_use", "check_failed", "gone"].includes(kind),
  };
}

export const uploadFailureKey = (kind: UploadFailureKind) =>
  `model_registries.upload.failures.${kind}`;

/** Bytes per second over a sliding window of `[time ms, bytes]` samples, or
 * null until the window spans a second. */
export function uploadSpeed(samples: [number, number][]): number | null {
  if (samples.length < 2) return null;

  const [t0, b0] = samples[0];
  const [t1, b1] = samples[samples.length - 1];

  if (t1 - t0 < 1000) return null;

  return ((b1 - b0) * 1000) / (t1 - t0);
}

/** Seconds left at `speed`, or null when it cannot be estimated. */
export function secondsLeft(
  remaining: number,
  speed: number | null,
): number | null {
  if (remaining <= 0) return 0;
  if (!speed || speed <= 0) return null;

  return Math.ceil(remaining / speed);
}

/** Splits seconds into the largest two units, for "about 3 min 20 s left". */
function durationParts(seconds: number): {
  hours: number;
  minutes: number;
  seconds: number;
} {
  return {
    hours: Math.floor(seconds / 3600),
    minutes: Math.floor((seconds % 3600) / 60),
    seconds: seconds % 60,
  };
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** "3 min 20 s": the largest two units of `seconds`. */
export function formatDuration(seconds: number, t: Translate): string {
  const { hours, minutes, seconds: s } = durationParts(seconds);
  const unit = (key: string, count: number) =>
    t(`model_registries.upload.progress.${key}`, { count });
  const parts = hours
    ? [unit("hours", hours), unit("minutes", minutes)]
    : minutes
      ? [unit("minutes", minutes), unit("seconds", s)]
      : [unit("seconds", s)];

  return parts.join(" ");
}

/** Whole percent, never 100 before the end. */
export function percent(done: number, total: number): number {
  if (total <= 0) return 100;
  if (done >= total) return 100;

  return Math.min(99, Math.floor((done * 100) / total));
}

/** The message for a completion step; no step yet means it is starting. */
export function completionStepKey(step: string | undefined): string {
  return step === "checking" || step === "hashing" || step === "publishing"
    ? `model_registries.upload.steps.${step}`
    : "model_registries.upload.steps.starting";
}

/** Files listed under the progress bar: the ones in flight first, then the
 * ones waiting, at most `limit`; finished files are only counted. */
export function visibleFiles<T extends { state: string }>(
  files: T[],
  limit = 20,
): { shown: T[]; hidden: number } {
  const active = files.filter(
    (f) => f.state === "uploading" || f.state === "retrying",
  );
  const waiting = files.filter((f) => f.state === "waiting");
  const pending = [...active, ...waiting];

  return {
    shown: pending.slice(0, limit),
    hidden: Math.max(0, pending.length - limit),
  };
}
