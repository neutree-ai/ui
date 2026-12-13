import { REST_URL } from "@/foundation/lib/api";
import type { RegistryProblem } from "@/foundation/model-reference/registry-models";
import { authHeaders } from "@/foundation/model-reference/registry-models";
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
    const message =
      body.message ||
      (body.error
        ? body.required
          ? `${body.error} (${body.required})`
          : body.error
        : statusText);

    return new UploadRequestError(status, message, {
      reason: body.reason,
      problems: body.problems,
      references: body.references,
      retryAfterS: seconds,
    });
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

async function request<T>(
  url: string,
  init: RequestInit & { json?: unknown },
): Promise<T | null> {
  const { json, ...rest } = init;
  let res: Response;

  try {
    res = await fetch(url, {
      ...rest,
      headers: {
        ...authHeaders(),
        ...(json === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: json === undefined ? undefined : JSON.stringify(json),
    });
  } catch (err) {
    if (rest.signal?.aborted) throw new UploadAbortedError();
    throw new UploadRequestError(0, String(err));
  }

  if (!res.ok) {
    throw parseUploadError(
      res.status,
      res.statusText,
      await res.text(),
      res.headers.get("Retry-After"),
    );
  }

  if (res.status === 204) return null;

  return (await res.json()) as T;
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
  remove(target: UploadTarget, id: string): Promise<void>;
  complete(
    target: UploadTarget,
    id: string,
    force?: boolean,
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
   * receives the bytes of this request sent so far. */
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
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      signal.removeEventListener("abort", abort);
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
      signal.removeEventListener("abort", abort);
      reject(new UploadRequestError(0, "network error"));
    };
    xhr.onabort = () => {
      signal.removeEventListener("abort", abort);
      reject(new UploadAbortedError());
    };
    xhr.send(blob);
  });
}

async function tusRequest(
  url: string,
  init: RequestInit,
  signal: AbortSignal,
): Promise<Response> {
  let res: Response;

  try {
    res = await fetch(url, {
      ...init,
      signal,
      headers: { ...authHeaders(), ...TUS_HEADERS, ...init.headers },
    });
  } catch (err) {
    if (signal.aborted) throw new UploadAbortedError();
    throw new UploadRequestError(0, String(err));
  }

  if (!res.ok) {
    throw parseUploadError(
      res.status,
      res.statusText,
      await res.text(),
      res.headers.get("Retry-After"),
    );
  }

  return res;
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
  async remove(target, id) {
    await request(sessionUrl(target, id), { method: "DELETE" });
  },
  async complete(target, id, force) {
    return (await request<UploadSession>(`${sessionUrl(target, id)}/complete`, {
      method: "POST",
      json: force ? { force: true } : undefined,
    })) as UploadSession;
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
