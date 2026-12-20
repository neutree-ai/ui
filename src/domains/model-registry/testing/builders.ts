import type { InboxEntry } from "@/domains/model-registry/lib/model-registries";
import {
  type RememberedUpload,
  storageKey,
  type UnfinishedUpload,
} from "@/domains/model-registry/lib/model-upload-store";
import type { UploadTaskState } from "@/domains/model-registry/lib/model-upload-task";
import {
  UploadAbortedError,
  type UploadApi,
  UploadRequestError,
  type UploadSession,
  type UploadTarget,
} from "@/domains/model-registry/lib/model-uploads";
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

/** An uploading session "qwen:v1" with no files. */
export function makeUploadSession(
  overrides: Partial<UploadSession> = {},
): UploadSession {
  return {
    id: "s1",
    name: "qwen",
    version: "v1",
    force: false,
    created_at: "",
    phase: "uploading",
    complete: false,
    files: [],
    ...overrides,
  };
}

/** An unfinished session as the server confirmed it, remembered from the
 * directory "Qwen". */
export function makeUnfinishedUpload(
  session: Partial<UploadSession> = {},
): UnfinishedUpload {
  const s = makeUploadSession(session);
  return {
    remembered: { id: s.id, name: s.name, version: s.version, root: "Qwen" },
    session: s,
  };
}

/** A task uploading "qwen:v1" at 10%. */
export function makeTaskState(
  overrides: Partial<UploadTaskState> = {},
): UploadTaskState {
  return {
    phase: "uploading",
    id: "s1",
    name: "qwen",
    version: "v1",
    files: [],
    totalBytes: 1000,
    sentBytes: 100,
    doneFiles: 0,
    percent: 10,
    speed: 50,
    secondsLeft: 18,
    completion: null,
    result: null,
    failure: null,
    retrying: false,
    waiting: false,
    ...overrides,
  };
}

/** A file picked with `webkitdirectory` at `relative` (`<root>/<path>`). */
export function pickedFile(relative: string, size: number): File {
  const file = new File(
    [new Uint8Array(size)],
    relative.split("/").pop() ?? "",
  );
  Object.defineProperty(file, "webkitRelativePath", { value: relative });
  return file;
}

/** Writes a remembered session the way the upload store does. */
export function remember(
  target: UploadTarget,
  upload: Partial<RememberedUpload> & { id: string },
) {
  const record = { name: "qwen", version: upload.id, root: "qwen", ...upload };
  localStorage.setItem(storageKey(target, record), JSON.stringify(record));
}

export type FakeUploadFile = {
  path: string;
  size: number;
  created: boolean;
  offset: number;
};

/** Files `f0`, `f1`, ... of the given sizes, none created yet. */
export const freshUploadFiles = (sizes: number[]): FakeUploadFile[] =>
  sizes.map((size, i) => ({ path: `f${i}`, size, created: false, offset: 0 }));

/** The picked files for `files`, filled with zeros. */
export const uploadBlobs = (files: FakeUploadFile[]) =>
  files.map((f) => new File([new Uint8Array(f.size)], f.path));

/**
 * An in-memory upload server holding one session. `fail` queues errors per
 * call kind; `completion` lists the phases the session reports after
 * complete, one per status read.
 */
export function fakeUploadServer(
  files: FakeUploadFile[],
  {
    id = "s1",
    version = "v1",
    completion = ["completing", "completed"] as UploadSession["phase"][],
  } = {},
) {
  const calls: string[] = [];
  const fail: Record<string, Error[]> = {};
  let inFlight = 0;
  let maxInFlight = 0;
  let phase: UploadSession["phase"] = "uploading";
  let reads = 0;
  let error: UploadSession["error"];
  let completes = 0;

  const session = (): UploadSession =>
    makeUploadSession({
      id,
      version,
      phase,
      complete: files.every((f) => f.offset === f.size && f.created),
      files: files.map((f, index) => ({
        index,
        ...f,
        complete: f.created && f.offset === f.size,
      })),
      completion: {
        step: "hashing",
        hash_bytes: 10,
        hashed_bytes: 5,
        started_at: `2026-01-01T00:00:0${completes}Z`,
        updated_at: "",
      },
      error,
      result:
        phase === "completed"
          ? { name: "qwen", version, warnings: null }
          : undefined,
    });

  const maybeFail = (kind: string) => {
    const e = fail[kind]?.shift();
    if (e) throw e;
  };

  const api: UploadApi = {
    create: async () => session(),
    async get() {
      calls.push("get");
      maybeFail("get");
      if (phase === "completing") {
        const next = completion[Math.min(reads++, completion.length - 1)];
        if (next === "failed") {
          error = { reason: "complete_interrupted", message: "went away" };
        }
        phase = next;
      }
      return session();
    },
    async remove() {
      calls.push("remove");
      maybeFail("remove");
    },
    async complete(_t, _id, force) {
      calls.push(force ? "complete:force" : "complete");
      maybeFail("complete");
      phase = "completing";
      completes += 1;
      reads = 0;
      error = undefined;
      return session();
    },
    async createFile(_t, _id, file) {
      calls.push(`create:${file.path}`);
      maybeFail("createFile");
      const f = files.find((x) => x.path === file.path);
      if (f?.created) {
        throw new UploadRequestError(409, "exists", {
          reason: "ERR_UPLOAD_EXISTS",
        });
      }
      if (f) f.created = true;
    },
    async fileOffset(_t, _id, index) {
      calls.push(`head:${index}`);
      maybeFail("fileOffset");
      return files[index].offset;
    },
    async patchFile(_t, _id, index, offset, blob, signal, onProgress) {
      calls.push(`patch:${index}@${offset}`);
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        await Promise.resolve();
        if (signal.aborted) throw new UploadAbortedError();
        maybeFail("patchFile");
        onProgress(blob.size);
        files[index].offset = offset + blob.size;
        return files[index].offset;
      } finally {
        inFlight -= 1;
      }
    },
  };

  return { api, calls, fail, maxInFlight: () => maxInFlight, session };
}
