import { REST_URL } from "@/foundation/lib/api";
import type { RegistryProblem } from "@/foundation/model-reference/registry-models";
import {
  authHeaders,
  describeErrorBody,
} from "@/foundation/model-reference/registry-models";
import { getErrorMessage } from "@/foundation/scene/error-message";
import type { ModelReference } from "@/foundation/types/model-types";

/**
 * The browser upload routes of a model registry:
 * `/workspaces/:workspace/model_registries/:registry/uploads`. A session is one
 * model directory; each file in it is a tus 1.0 upload created under
 * `.../uploads/:id/files` and addressed by its index in the manifest.
 */

export type UploadManifestFile = { path: string; size: number };

export type UploadPhase = "uploading" | "completing" | "completed" | "failed";

export type UploadCompleteStep = "checking" | "hashing" | "publishing";

export type UploadFileStatus = UploadManifestFile & {
  index: number;
  created: boolean;
  offset: number;
  complete: boolean;
};

export type UploadSession = {
  id: string;
  name: string;
  version: string;
  force: boolean;
  created_at: string;
  phase: UploadPhase;
  /** Every file is in full, so the session can be completed. */
  complete: boolean;
  files: UploadFileStatus[];
  completion?: {
    step?: UploadCompleteStep;
    hash_bytes: number;
    hashed_bytes: number;
    started_at: string;
    updated_at: string;
  };
  error?: {
    reason: string;
    message: string;
    problems?: RegistryProblem[];
  };
  result?: {
    name: string;
    version: string;
    warnings: RegistryProblem[] | null;
  };
};

export type CreateUploadBody = {
  name: string;
  version?: string;
  force?: boolean;
  files: UploadManifestFile[];
};

/**
 * A refused or failed upload request. `reason` is the server's machine-readable
 * refusal: `{reason}` from the session routes, or the tus error code
 * (`ERR_LOCK_TIMEOUT`, ...) from the file routes, which answer in plain text.
 * `status` 0 means the request never got an answer.
 */
export class UploadRequestError extends Error {
  readonly status: number;
  readonly reason?: string;
  readonly problems: RegistryProblem[];
  readonly references: ModelReference[];
  /** The server's `Retry-After`, in seconds. */
  readonly retryAfterS?: number;

  constructor(
    status: number,
    message: string,
    extra: {
      reason?: string;
      problems?: RegistryProblem[];
      references?: ModelReference[];
      retryAfterS?: number;
    } = {},
  ) {
    super(message);
    this.name = "UploadRequestError";
    this.status = status;
    this.reason = extra.reason;
    this.problems = extra.problems ?? [];
    this.references = extra.references ?? [];
    this.retryAfterS = extra.retryAfterS;
  }
}

/**
 * How long an upload request may go without progress (bytes sent or an answer)
 * before it is given up and retried. A connection to a replica that vanished
 * without closing it never fails on its own, and the proxies in front of the
 * API allow an hour. A moving link reports progress many times a second.
 */
export const UPLOAD_STALL_MS = 60_000;

/**
 * How long a PATCH waits for its answer once its body is handed to the
 * network: the socket buffer still drains over a slow link, and the server
 * then flushes the bytes to storage and saves their checksum.
 */
export const UPLOAD_ANSWER_MS = 120_000;

/** The `reason` of a request given up by `UPLOAD_STALL_MS`/`UPLOAD_ANSWER_MS`.
 * Its status is 0, so it is retried like any lost connection. */
export const STALLED_REASON = "request_stalled";

/**
 * Bounds complete and delete, which first take every lock of the session: the
 * server takes them 16 at a time and waits up to 20 seconds per batch for a
 * replica that went away.
 */
export function sessionLockTimeoutMs(files: number): number {
  return UPLOAD_STALL_MS + Math.ceil((files + 1) / 16) * 20_000;
}

function stalledError(ms: number): UploadRequestError {
  return new UploadRequestError(
    0,
    `no answer from the server for ${Math.round(ms / 1000)} s`,
    { reason: STALLED_REASON },
  );
}

/** The request was aborted on purpose: pause, cancel or close. */
export class UploadAbortedError extends Error {
  constructor() {
    super("aborted");
    this.name = "UploadAbortedError";
  }
}

type ErrorBody = {
  message?: string;
  reason?: string;
  error?: string;
  required?: string;
  problems?: RegistryProblem[];
  references?: ModelReference[];
};

/** Reads an error answer: JSON from the session routes and the permission
 * check, `ERR_CODE: message` text from tus. */
export function parseUploadError(
  status: number,
  statusText: string,
  text: string,
  retryAfter?: string | null,
): UploadRequestError {
  let body: ErrorBody | null = null;
  // Only the seconds form; the server does not send dates.
  const seconds = /^\d+$/.test(retryAfter?.trim() ?? "")
    ? Number(retryAfter)
    : undefined;

  try {
    body = JSON.parse(text) as ErrorBody;
  } catch {
    // tus answers in plain text.
  }

  if (body && typeof body === "object") {
    const { message, error, required } = body;

    return new UploadRequestError(
      status,
      describeErrorBody({ message, error, required }, statusText),
      {
        reason: body.reason,
        problems: body.problems,
        references: body.references,
        retryAfterS: seconds,
      },
    );
  }

  const tus = /^(ERR_[A-Z_]+):\s*(.*)$/s.exec(text.trim());

  if (tus) {
    return new UploadRequestError(status, tus[2].trim() || tus[1], {
      reason: tus[1],
      retryAfterS: seconds,
    });
  }

  return new UploadRequestError(status, text.trim() || statusText, {
    retryAfterS: seconds,
  });
}

function uploadsUrl(workspace: string, registry: string): string {
  return `${REST_URL}/workspaces/${encodeURIComponent(
    workspace,
  )}/model_registries/${encodeURIComponent(registry)}/uploads`;
}

/**
 * Runs `send` with a signal that ends when `signal` does or after `timeoutMs`,
 * whichever is first; the timeout rejects with the stalled error rather than as
 * an abort, so the caller retries.
 */
async function withTimeout<T>(
  signal: AbortSignal | null | undefined,
  timeoutMs: number,
  send: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  if (signal?.aborted) throw new UploadAbortedError();

  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);

  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    return await send(ctrl.signal);
  } catch (err) {
    if (timedOut && !signal?.aborted) throw stalledError(timeoutMs);
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/** Sends `init` with the auth headers and reads the answer with `read`, both
 * bounded by `timeoutMs`; a refusal rejects with the parsed
 * `UploadRequestError`. */
function send<T>(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  read: (res: Response) => Promise<T>,
): Promise<T> {
  const { signal: callerSignal, headers, ...rest } = init;

  return withTimeout(callerSignal, timeoutMs, async (signal) => {
    let res: Response;

    try {
      res = await fetch(url, {
        ...rest,
        signal,
        headers: { ...authHeaders(), ...headers },
      });
    } catch (err) {
      if (signal.aborted) throw new UploadAbortedError();
      throw new UploadRequestError(0, getErrorMessage(err, String(err)));
    }

    if (!res.ok) {
      throw parseUploadError(
        res.status,
        res.statusText,
        await res.text(),
        res.headers.get("Retry-After"),
      );
    }

    try {
      return await read(res);
    } catch (err) {
      if (signal.aborted) throw new UploadAbortedError();
      // The connection dropped mid-body, like a failed fetch.
      throw new UploadRequestError(0, getErrorMessage(err, String(err)));
    }
  });
}

function request<T>(
  url: string,
  { json, ...init }: RequestInit & { json?: unknown },
  timeoutMs = UPLOAD_STALL_MS,
): Promise<T | null> {
  return send(
    url,
    json === undefined
      ? init
      : {
          ...init,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(json),
        },
    timeoutMs,
    async (res) => (res.status === 204 ? null : ((await res.json()) as T)),
  );
}

/** Where one session lives; every session call takes it. */
export type UploadTarget = {
  workspace: string;
  registry: string;
};

const sessionUrl = (target: UploadTarget, id: string) =>
  `${uploadsUrl(target.workspace, target.registry)}/${encodeURIComponent(id)}`;

const TUS_HEADERS = { "Tus-Resumable": "1.0.0" };

/** Encodes `path` as tus Upload-Metadata: the key, a space, base64 of UTF-8. */
export function tusMetadata(path: string): string {
  const bytes = new TextEncoder().encode(path);
  let binary = "";

  for (const b of bytes) binary += String.fromCharCode(b);

  return `path ${btoa(binary)}`;
}

/** The calls an upload makes, so the orchestration can be tested without a
 * server. `uploadApi` is the real one. */
export type UploadApi = {
  create(target: UploadTarget, body: CreateUploadBody): Promise<UploadSession>;
  get(
    target: UploadTarget,
    id: string,
    signal?: AbortSignal,
  ): Promise<UploadSession>;
  /** `files`, the session's file count, bounds the wait for its locks. */
  remove(target: UploadTarget, id: string, files?: number): Promise<void>;
  complete(
    target: UploadTarget,
    id: string,
    force?: boolean,
    files?: number,
  ): Promise<UploadSession>;
  /** tus creation of one file. */
  createFile(
    target: UploadTarget,
    id: string,
    file: UploadManifestFile,
    signal: AbortSignal,
  ): Promise<void>;
  /** tus HEAD: the bytes the server holds for a file. */
  fileOffset(
    target: UploadTarget,
    id: string,
    index: number,
    signal: AbortSignal,
  ): Promise<number>;
  /** tus PATCH of `blob` at `offset`; resolves to the new offset. `onProgress`
   * receives the bytes of this request sent so far. A PATCH without progress
   * for `UPLOAD_STALL_MS`, or without an answer for `UPLOAD_ANSWER_MS` after
   * its body is sent, is given up with a stalled error. */
  patchFile(
    target: UploadTarget,
    id: string,
    index: number,
    offset: number,
    blob: Blob,
    signal: AbortSignal,
    onProgress: (sent: number) => void,
  ): Promise<number>;
};

function patchWithProgress(
  url: string,
  offset: number,
  blob: Blob,
  signal: AbortSignal,
  onProgress: (sent: number) => void,
): Promise<number> {
  // fetch reports no upload progress, so the data goes through XHR.
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new UploadAbortedError());
      return;
    }

    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stalledAfter = 0;
    const watch = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        stalledAfter = ms;
        xhr.abort();
      }, ms);
    };
    const settle = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    };

    signal.addEventListener("abort", abort, { once: true });
    xhr.open("PATCH", url);
    for (const [k, v] of Object.entries({
      ...authHeaders(),
      ...TUS_HEADERS,
      "Upload-Offset": String(offset),
      "Content-Type": "application/offset+octet-stream",
    })) {
      xhr.setRequestHeader(k, v);
    }
    xhr.upload.onprogress = (e) => {
      onProgress(e.loaded);
      watch(UPLOAD_STALL_MS);
    };
    xhr.upload.onload = () => watch(UPLOAD_ANSWER_MS);
    xhr.onload = () => {
      settle();
      if (xhr.status === 204 || xhr.status === 200) {
        const next = Number(xhr.getResponseHeader("Upload-Offset"));
        resolve(Number.isFinite(next) ? next : offset + blob.size);
        return;
      }
      reject(
        parseUploadError(
          xhr.status,
          xhr.statusText,
          xhr.responseText,
          xhr.getResponseHeader("Retry-After"),
        ),
      );
    };
    xhr.onerror = () => {
      settle();
      reject(new UploadRequestError(0, "network error"));
    };
    xhr.onabort = () => {
      settle();
      reject(
        stalledAfter && !signal.aborted
          ? stalledError(stalledAfter)
          : new UploadAbortedError(),
      );
    };
    watch(UPLOAD_STALL_MS);
    xhr.send(blob);
  });
}

function tusRequest(
  url: string,
  init: RequestInit,
  signal: AbortSignal,
): Promise<Response> {
  return send(
    url,
    { ...init, signal, headers: { ...TUS_HEADERS, ...init.headers } },
    UPLOAD_STALL_MS,
    async (res) => res,
  );
}

export const uploadApi: UploadApi = {
  async create(target, body) {
    return (await request<UploadSession>(
      uploadsUrl(target.workspace, target.registry),
      { method: "POST", json: body },
    )) as UploadSession;
  },
  async get(target, id, signal) {
    return (await request<UploadSession>(sessionUrl(target, id), {
      method: "GET",
      signal,
    })) as UploadSession;
  },
  async remove(target, id, files = 0) {
    await request(
      sessionUrl(target, id),
      { method: "DELETE" },
      sessionLockTimeoutMs(files),
    );
  },
  async complete(target, id, force, files = 0) {
    return (await request<UploadSession>(
      `${sessionUrl(target, id)}/complete`,
      { method: "POST", json: force ? { force: true } : undefined },
      sessionLockTimeoutMs(files),
    )) as UploadSession;
  },
  async createFile(target, id, file, signal) {
    await tusRequest(
      `${sessionUrl(target, id)}/files`,
      {
        method: "POST",
        headers: {
          "Upload-Length": String(file.size),
          "Upload-Metadata": tusMetadata(file.path),
        },
      },
      signal,
    );
  },
  async fileOffset(target, id, index, signal) {
    let res: Response;

    try {
      res = await tusRequest(
        `${sessionUrl(target, id)}/files/${index}`,
        { method: "HEAD", cache: "no-store" },
        signal,
      );
    } catch (err) {
      // A HEAD answer has no body to name the reason; a missing session is
      // told apart by the status read the caller makes next.
      if (err instanceof UploadRequestError && err.status === 404) {
        throw new UploadRequestError(404, "upload not found", {
          reason: "ERR_UPLOAD_NOT_FOUND",
        });
      }
      throw err;
    }

    return Number(res.headers.get("Upload-Offset") ?? 0);
  },
  patchFile(target, id, index, offset, blob, signal, onProgress) {
    return patchWithProgress(
      `${sessionUrl(target, id)}/files/${index}`,
      offset,
      blob,
      signal,
      onProgress,
    );
  },
};
