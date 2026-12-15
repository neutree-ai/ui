// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dismissTask,
  readUnfinishedUploads,
  rememberedUploads,
  startTask,
  tasksFor,
  UploadBusyError,
  unfinishedConflict,
  uploadBusy,
} from "@/domains/model-registry/lib/model-upload-store";
import {
  type ModelUploadTask,
  UploadLimiter,
} from "@/domains/model-registry/lib/model-upload-task";
import {
  UploadAbortedError,
  type UploadApi,
  UploadRequestError,
  type UploadSession,
} from "@/domains/model-registry/lib/model-uploads";

const target = { workspace: "default", registry: "nfs" };

const session = (id: string): UploadSession => ({
  id,
  name: "qwen",
  version: "v1",
  force: false,
  created_at: "",
  phase: "uploading",
  complete: false,
  files: [],
});

/** Answers each session's status reads from its own queue of errors, then
 * with the session. */
function fakeApi(errors: Record<string, Error[]>) {
  const reads: string[] = [];
  const api = {
    async get(_t, id) {
      reads.push(id);
      const err = errors[id]?.shift();
      if (err) throw err;
      return session(id);
    },
  } as UploadApi;
  return { api, reads };
}

const remember = (...ids: string[]) => {
  for (const id of ids) {
    localStorage.setItem(
      `neutree:model-uploads:default/nfs/qwen/${id}`,
      JSON.stringify({ id, name: "qwen", version: id, root: "qwen" }),
    );
  }
};

// Storage of its own: newer Node versions shadow jsdom's localStorage.
function stubStorage() {
  const items = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => items.set(k, v),
    removeItem: (k: string) => items.delete(k),
    key: (i: number) => [...items.keys()][i] ?? null,
    get length() {
      return items.size;
    },
  });
  return items;
}

describe("rememberedUploads", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads one record per model version of the registry and drops the old per-registry list", () => {
    const items = stubStorage();
    items.set(
      "neutree:model-uploads:default/nfs",
      JSON.stringify([{ id: "old", name: "a", version: "v1", root: "a" }]),
    );
    remember("v1", "v2");
    items.set(
      "neutree:model-uploads:default/other/qwen/v1",
      JSON.stringify({ id: "x", name: "qwen", version: "v1", root: "q" }),
    );

    expect(rememberedUploads(target).map((u) => u.id)).toEqual(["v1", "v2"]);
    expect(items.has("neutree:model-uploads:default/nfs")).toBe(false);
  });
});

describe("unfinishedConflict", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("finds a remembered session of the same version until the server's list says otherwise", () => {
    stubStorage();
    remember("v1", "v2");
    const confirmed = [
      {
        remembered: { id: "v2", name: "qwen", version: "v2", root: "qwen" },
        session: session("v2"),
      },
    ];

    expect(unfinishedConflict(target, "Qwen", "V1", undefined)?.id).toBe("v1");
    expect(unfinishedConflict(target, "qwen", "v3", undefined)).toBeNull();
    expect(unfinishedConflict(target, "qwen", "", undefined)).toBeNull();
    // The server no longer has v1; v2 is still unfinished.
    expect(unfinishedConflict(target, "qwen", "v1", confirmed)).toBeNull();
    expect(unfinishedConflict(target, "qwen", "v2", confirmed)?.id).toBe("v2");
  });
});

describe("readUnfinishedUploads", () => {
  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => {
    stubStorage();
  });

  it("waits out a slow or busy server and forgets sessions it no longer has", async () => {
    remember("a", "b");
    const { api, reads } = fakeApi({
      a: [
        new UploadRequestError(503, "slow", {
          reason: "storage_slow",
          retryAfterS: 5,
        }),
        new UploadRequestError(503, "busy", {
          reason: "too_many_uploads",
          retryAfterS: 2,
        }),
        new UploadRequestError(0, "network error"),
      ],
      b: [new UploadRequestError(404, "gone", { reason: "not_found" })],
    });
    const waits: number[] = [];

    const found = await readUnfinishedUploads(api, target, undefined, {
      sleep: async (ms) => {
        waits.push(ms);
      },
      retryDelaysS: [1],
    });

    expect(found.map((u) => u.session.id)).toEqual(["a"]);
    expect(waits).toEqual([5000, 2000, 1000]);
    expect(reads.filter((id) => id === "a")).toHaveLength(4);
    expect(rememberedUploads(target).map((u) => u.id)).toEqual(["a"]);
  });

  it("stops waiting when aborted", async () => {
    remember("a");
    const { api } = fakeApi({
      a: [new UploadRequestError(503, "slow", { reason: "storage_slow" })],
    });
    const abort = new AbortController();

    let waiting = false;

    const read = readUnfinishedUploads(api, target, abort.signal, {
      sleep: (_ms, signal) =>
        new Promise((_, reject) => {
          waiting = true;
          signal?.addEventListener("abort", () =>
            reject(new UploadAbortedError()),
          );
        }),
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(waiting).toBe(true);
    abort.abort();

    await expect(read).rejects.toBeInstanceOf(UploadAbortedError);
    expect(rememberedUploads(target).map((u) => u.id)).toEqual(["a"]);
  });
});

/** An in-memory server holding several sessions; each file is fresh. */
function fakeServer() {
  type Held = { session: UploadSession; offsets: number[] };
  const held = new Map<string, Held>();
  let inFlight = 0;
  let peak = 0;

  const view = ({ session, offsets }: Held): UploadSession => ({
    ...session,
    files: session.files.map((f, i) => ({
      ...f,
      offset: offsets[i],
      complete: offsets[i] === f.size && f.created,
    })),
  });

  const api = {
    async get(_t, id) {
      return view(held.get(id) as Held);
    },
    async complete(_t, id) {
      const h = held.get(id) as Held;
      h.session = {
        ...h.session,
        phase: "completed",
        result: {
          name: h.session.name,
          version: h.session.version,
          warnings: null,
        },
      };
      return view(h);
    },
    async createFile(_t, id, file) {
      const h = held.get(id) as Held;
      const f = h.session.files.find((x) => x.path === file.path);
      if (f) f.created = true;
    },
    async fileOffset(_t, id, index) {
      return (held.get(id) as Held).offsets[index];
    },
    async patchFile(_t, id, index, offset, blob, _signal, onProgress) {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      try {
        await new Promise((r) => setTimeout(r, 1));
        onProgress(blob.size);
        const h = held.get(id) as Held;
        h.offsets[index] = offset + blob.size;
        return h.offsets[index];
      } finally {
        inFlight -= 1;
      }
    },
    async remove() {},
    async create() {
      throw new Error("not used");
    },
  } as UploadApi;

  const open = (id: string, version: string, sizes: number[]) => {
    const session: UploadSession = {
      id,
      name: "qwen",
      version,
      force: false,
      created_at: "",
      phase: "uploading",
      complete: false,
      files: sizes.map((size, index) => ({
        index,
        path: `f${index}`,
        size,
        created: false,
        offset: 0,
        complete: false,
      })),
    };
    held.set(id, { session, offsets: sizes.map(() => 0) });
    return session;
  };

  return { api, open, peak: () => peak };
}

const settled = (task: ModelUploadTask) =>
  new Promise<void>((resolve) => {
    const check = () => {
      if (task.getState().phase === "completed") resolve();
    };
    task.subscribe(check);
    check();
  });

const blobs = (sizes: number[]) =>
  sizes.map((size, i) => new File([new Uint8Array(size)], `f${i}`));

describe("startTask", () => {
  afterEach(() => {
    for (const task of tasksFor(target)) dismissTask(task);
    vi.unstubAllGlobals();
  });
  beforeEach(() => {
    stubStorage();
  });

  it("runs two model versions at once within the tab's three upload slots", async () => {
    const server = fakeServer();
    const deps = {
      api: server.api,
      limiter: new UploadLimiter(3),
      chunkBytes: 4,
      concurrency: 3,
      pollMs: 1,
      progressThrottleMs: 0,
    };
    const sizes = [12, 12, 12, 12];

    const a = startTask(
      target,
      server.open("a", "v1", sizes),
      blobs(sizes),
      "qwen",
      deps,
    );
    const b = startTask(
      target,
      server.open("b", "v2", sizes),
      blobs(sizes),
      "qwen",
      deps,
    );

    expect(tasksFor(target)).toEqual([a, b]);
    expect(rememberedUploads(target).map((u) => u.id)).toEqual(["a", "b"]);

    await Promise.all([settled(a), settled(b)]);

    expect(server.peak()).toBe(3);
    expect(rememberedUploads(target)).toEqual([]);
  });

  it("refuses a second task for a model version that is still held", () => {
    const server = fakeServer();
    const deps = { api: server.api, limiter: new UploadLimiter(3) };
    const first = startTask(
      target,
      server.open("a", "v1", [4]),
      blobs([4]),
      "qwen",
      deps,
    );
    first.pause();

    expect(uploadBusy(target, "qwen", "v1")).toBe(true);
    expect(uploadBusy(target, "qwen", "v2")).toBe(false);
    expect(() =>
      startTask(target, server.open("b", "v1", [4]), blobs([4]), "qwen", deps),
    ).toThrow(UploadBusyError);
    expect(tasksFor(target)).toEqual([first]);
  });
});
