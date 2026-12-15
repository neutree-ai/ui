// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  ModelUploadTask,
  readSession,
  UploadLimiter,
  type UploadTaskState,
} from "@/domains/model-registry/lib/model-upload-task";
import {
  STALLED_REASON,
  UploadAbortedError,
  type UploadApi,
  UploadRequestError,
  type UploadSession,
} from "@/domains/model-registry/lib/model-uploads";

const target = { workspace: "default", registry: "nfs" };

type FakeFile = {
  path: string;
  size: number;
  created: boolean;
  offset: number;
};

/**
 * An in-memory upload server. `fail` queues errors per call kind; `completion`
 * lists the phases the session reports after complete, one per status read.
 */
function fakeServer(
  files: FakeFile[],
  { completion = ["completing", "completed"] as UploadSession["phase"][] } = {},
) {
  const calls: string[] = [];
  const fail: Record<string, Error[]> = {};
  let inFlight = 0;
  let maxInFlight = 0;
  let phase: UploadSession["phase"] = "uploading";
  let reads = 0;
  let error: UploadSession["error"];
  let completes = 0;

  const session = (): UploadSession => ({
    id: "s1",
    name: "qwen",
    version: "v1",
    force: false,
    created_at: "",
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
        ? { name: "qwen", version: "v1", warnings: null }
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

const delays: number[] = [];
const sleep = async (ms: number, signal?: AbortSignal) => {
  delays.push(ms);
  if (signal?.aborted) throw new UploadAbortedError();
};

const blobs = (files: FakeFile[]) =>
  files.map((f) => new File([new Uint8Array(f.size)], f.path));

const fresh = (sizes: number[]): FakeFile[] =>
  sizes.map((size, i) => ({ path: `f${i}`, size, created: false, offset: 0 }));

function run(
  files: FakeFile[],
  opts: Parameters<typeof fakeServer>[1] = {},
  limiter = new UploadLimiter(3),
) {
  delays.length = 0;
  const server = fakeServer(files, opts);
  const task = new ModelUploadTask(target, server.session(), blobs(files), {
    api: server.api,
    limiter,
    sleep,
    chunkBytes: 4,
    concurrency: 3,
    retryDelaysS: [1, 3],
    pollMs: 10,
    progressThrottleMs: 0,
  });
  return { server, task, state: (): UploadTaskState => task.getState() };
}

const netErr = () => new UploadRequestError(0, "network error");

describe("ModelUploadTask", () => {
  it("uploads every file in chunks, three at a time, then publishes", async () => {
    const { server, task, state } = run(fresh([10, 3, 0, 5, 4]));

    await task.start();

    expect(state().phase).toBe("completed");
    expect(state().result).toEqual({
      name: "qwen",
      version: "v1",
      warnings: [],
    });
    expect(state().sentBytes).toBe(22);
    expect(server.maxInFlight()).toBeLessThanOrEqual(3);
    expect(server.calls.filter((c) => c.startsWith("patch:0"))).toEqual([
      "patch:0@0",
      "patch:0@4",
      "patch:0@8",
    ]);
    // A file of no bytes is complete once created.
    expect(server.calls.some((c) => c.startsWith("patch:2"))).toBe(false);
    expect(server.calls.filter((c) => c === "complete")).toHaveLength(1);
  });

  it("resumes from the server's offsets and skips finished files", async () => {
    const files = [
      { path: "a", size: 4, created: true, offset: 4 },
      { path: "b", size: 8, created: true, offset: 6 },
      { path: "c", size: 2, created: false, offset: 0 },
    ];
    const { server, task, state } = run(files);

    await task.start();

    expect(state().phase).toBe("completed");
    expect(
      server.calls.filter((c) => /^(create|head|patch)/.test(c)).sort(),
    ).toEqual(["create:c", "head:1", "patch:1@6", "patch:2@0"].sort());
  });

  it("retries a failed request after a delay and resumes from the server's offset", async () => {
    const { server, task, state } = run(fresh([8]));
    server.fail.patchFile = [
      netErr(),
      new UploadRequestError(500, "lock", { reason: "ERR_LOCK_TIMEOUT" }),
    ];

    await task.start();

    expect(state().phase).toBe("completed");
    expect(delays.slice(0, 2)).toEqual([1000, 3000]);
    expect(server.calls.filter((c) => c.startsWith("head"))).toHaveLength(2);
  });

  it("resumes on another replica when the server shuts down mid-upload", async () => {
    const { server, task, state } = run(fresh([8]));
    server.fail.patchFile = [
      new UploadRequestError(503, "shutting down", {
        reason: "ERR_SERVER_SHUTDOWN",
      }),
    ];
    server.fail.fileOffset = [
      new UploadRequestError(503, "shutting down", { reason: "unavailable" }),
    ];

    await task.start();

    expect(state().phase).toBe("completed");
    expect(delays.slice(0, 2)).toEqual([1000, 3000]);
    expect(server.calls.filter((c) => /^(create|head|patch)/.test(c))).toEqual([
      "create:f0",
      "patch:0@0",
      "head:0",
      "head:0",
      "patch:0@0",
      "patch:0@4",
    ]);
  });

  it("stops after the retries run out without progress, and continues on resume", async () => {
    const { server, task, state } = run(fresh([8]));
    server.fail.patchFile = [netErr(), netErr(), netErr()];

    await task.start();

    expect(state().phase).toBe("failed");
    expect(state().failure).toMatchObject({
      stage: "upload",
      failure: { kind: "network" },
    });

    await task.resume();

    expect(state().phase).toBe("completed");
  });

  it("resumes a file whose create answers that it exists", async () => {
    const files = fresh([4]);
    const { server, task, state } = run(files);
    // The first create reached the server but its answer was lost.
    const create = server.api.createFile;
    server.api.createFile = async (...args) => {
      server.api.createFile = create;
      await create(...args);
      throw netErr();
    };

    await task.start();

    expect(state().phase).toBe("completed");
    expect(server.calls.filter((c) => /^(create|head|patch)/.test(c))).toEqual([
      "create:f0",
      "create:f0",
      "head:0",
      "patch:0@0",
    ]);
  });

  it("reports a failed complete and publishes when completed again", async () => {
    const completion: UploadSession["phase"][] = ["completing", "failed"];
    const { server, task, state } = run(fresh([4]), { completion });

    await task.start();

    expect(state().phase).toBe("failed");
    expect(state().failure).toMatchObject({
      stage: "complete",
      failure: { kind: "complete_interrupted", detail: "went away" },
    });

    completion[1] = "completed";
    await task.completeAgain();

    expect(state().phase).toBe("completed");
    expect(server.calls.filter((c) => c === "complete")).toHaveLength(2);
  });

  it("follows a complete another tab started", async () => {
    const { server, task, state } = run(fresh([8]));
    server.fail.patchFile = [
      new UploadRequestError(409, "busy", { reason: "upload_busy" }),
    ];
    // The other tab's complete is already running on the server.
    const original = server.api.get;
    let first = true;
    server.api.get = async (t, id) => {
      if (first) {
        first = false;
        await server.api.complete(t, id);
      }
      return original(t, id);
    };

    await task.start();

    expect(state().phase).toBe("completed");
  });

  it("retries a busy session that is not completing, as after a replica crash", async () => {
    const { server, task, state } = run(fresh([8]));
    server.fail.patchFile = [
      new UploadRequestError(409, "busy", { reason: "upload_busy" }),
    ];

    await task.start();

    expect(state().phase).toBe("completed");
    expect(delays[0]).toBe(1000);
  });

  it("ignores status reads that predate its complete", async () => {
    const completion: UploadSession["phase"][] = ["completing", "failed"];
    const { server, task, state } = run(fresh([4]), { completion });
    await task.start();
    const earlier = await server.api.get(target, "s1");
    expect(earlier.phase).toBe("failed");

    // The first read after completing again comes through a lagging replica.
    completion[1] = "completed";
    const get = server.api.get;
    let lagging = 1;
    server.api.get = async (t, id) => (lagging-- > 0 ? earlier : get(t, id));
    const phases: string[] = [];
    task.subscribe(() => phases.push(task.getState().phase));

    await task.completeAgain();

    expect(state().phase).toBe("completed");
    expect(phases.slice(1)).not.toContain("failed");
  });

  it("keeps polling while the server's storage is slow to answer", async () => {
    const { server, task, state } = run(fresh([4]));
    // More slow answers than the retry budget, as while NFS holds the session.
    const complete = server.api.complete;
    server.api.complete = async (...args) => {
      server.fail.get = Array.from(
        { length: 10 },
        () => new UploadRequestError(503, "slow", { reason: "storage_slow" }),
      );
      return complete(...args);
    };

    await task.start();

    expect(state().phase).toBe("completed");
    expect(server.calls.filter((c) => c === "get").length).toBeGreaterThan(10);
  });

  it("waits on a server busy with other uploads without using the retries", async () => {
    const { server, task, state } = run(fresh([8]));
    // More busy answers than the retry budget of two.
    server.fail.patchFile = Array.from(
      { length: 5 },
      () =>
        new UploadRequestError(503, "busy", {
          reason: "too_many_uploads",
          retryAfterS: 7,
        }),
    );
    const seen = new Set<string>();
    task.subscribe(() => {
      for (const f of state().files) seen.add(f.state);
      if (state().retrying) seen.add("task-retrying");
      if (state().waiting) seen.add("task-waiting");
    });

    await task.start();

    expect(state().phase).toBe("completed");
    expect(delays.slice(0, 5)).toEqual([7000, 7000, 7000, 7000, 7000]);
    expect(seen.has("retrying")).toBe(false);
    expect(seen.has("task-retrying")).toBe(false);
    // Its only file waits, so the task as a whole is waiting.
    expect(seen.has("task-waiting")).toBe(true);
    expect(state().waiting).toBe(false);
  });

  it("is not waiting while another of its files still sends", async () => {
    const { server, task, state } = run(fresh([8, 8]));
    server.fail.patchFile = [
      new UploadRequestError(503, "busy", { reason: "too_many_uploads" }),
    ];
    let waitingSeen = false;
    task.subscribe(() => {
      waitingSeen ||= state().waiting;
    });

    await task.start();

    expect(state().phase).toBe("completed");
    expect(waitingSeen).toBe(false);
  });

  it("waits a default time when a busy server names none", async () => {
    const { server, task, state } = run(fresh([4]));
    server.fail.patchFile = [
      new UploadRequestError(503, "busy", { reason: "too_many_uploads" }),
    ];

    await task.start();

    expect(state().phase).toBe("completed");
    expect(delays[0]).toBe(5000);
  });

  it("fails a file that waits too long without progress", async () => {
    const { server, task, state } = run(fresh([4]));
    // Two 5-hour waits pass the 6-hour cap; then the two retries run out.
    server.fail.patchFile = Array.from(
      { length: 5 },
      () =>
        new UploadRequestError(503, "busy", {
          reason: "too_many_uploads",
          retryAfterS: 5 * 60 * 60,
        }),
    );

    await task.start();

    expect(state().phase).toBe("failed");
    expect(delays).toEqual([
      5 * 60 * 60 * 1000,
      5 * 60 * 60 * 1000,
      1000,
      3000,
    ]);
  });

  it("retries a file another replica does not see yet", async () => {
    const { server, task, state } = run(fresh([8]));
    server.fail.patchFile = [
      new UploadRequestError(404, "upload not found", {
        reason: "ERR_UPLOAD_NOT_FOUND",
      }),
    ];

    await task.start();

    expect(state().phase).toBe("completed");
  });

  it("stops when the session is gone", async () => {
    const { server, task, state } = run(fresh([8]));
    server.fail.patchFile = [
      new UploadRequestError(404, "gone", { reason: "not_found" }),
    ];

    await task.start();

    expect(state().failure).toMatchObject({ failure: { kind: "gone" } });
  });

  it("deletes the session on cancel", async () => {
    const { server, task, state } = run(fresh([8]));
    const started = task.start();
    task.pause();
    await started;

    expect(state().phase).toBe("paused");

    await task.cancel();

    expect(state().phase).toBe("cancelled");
    expect(server.calls).toContain("remove");
  });

  it("keeps the upload when the server refuses the cancel", async () => {
    const { server, task, state } = run(fresh([8]));
    server.fail.remove = [new UploadRequestError(500, "boom")];
    const started = task.start();
    task.pause();
    await started;

    await task.cancel();

    expect(state().phase).toBe("paused");
    expect(state().failure?.stage).toBe("cancel");
  });

  it("shares the upload slots between tasks running together", async () => {
    const limiter = new UploadLimiter(3);
    const filesA = fresh([10, 10, 10, 10]);
    const filesB = fresh([10, 10, 10, 10]);
    // One server per task; track the combined in-flight count via a wrapper.
    const a = run(filesA, {}, limiter);
    const b = run(filesB, {}, limiter);
    let inFlight = 0;
    let peak = 0;
    for (const { server } of [a, b]) {
      const patch = server.api.patchFile;
      server.api.patchFile = async (...args) => {
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        try {
          return await patch(...args);
        } finally {
          inFlight -= 1;
        }
      };
    }

    await Promise.all([a.task.start(), b.task.start()]);

    expect(a.state().phase).toBe("completed");
    expect(b.state().phase).toBe("completed");
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(3);
  });

  it("frees slots when a task is paused so another task proceeds", async () => {
    const limiter = new UploadLimiter(1);
    const a = run(fresh([8, 8]), {}, limiter);
    const b = run(fresh([8]), {}, limiter);
    const startedA = a.task.start();
    a.task.pause();
    await startedA;

    expect(a.state().phase).toBe("paused");

    await b.task.start();

    expect(b.state().phase).toBe("completed");
  });

  it("releases a slot while a file waits to retry", async () => {
    const limiter = new UploadLimiter(1);
    const a = run(fresh([8]), {}, limiter);
    a.server.fail.patchFile = [netErr()];
    let slotFreeDuringBackoff = false;
    const task = new ModelUploadTask(
      target,
      a.server.session(),
      blobs([{ path: "f0", size: 8, created: false, offset: 0 }]),
      {
        api: a.server.api,
        limiter,
        chunkBytes: 4,
        retryDelaysS: [1],
        pollMs: 10,
        progressThrottleMs: 0,
        sleep: async () => {
          const release = await limiter.acquire();
          slotFreeDuringBackoff = true;
          release();
        },
      },
    );

    await task.start();

    expect(slotFreeDuringBackoff).toBe(true);
    expect(task.getState().phase).toBe("completed");
  });

  it("retries a stalled PATCH as Retrying, with its slot free meanwhile", async () => {
    const limiter = new UploadLimiter(1);
    const a = run(fresh([8]), {}, limiter);
    a.server.fail.patchFile = [
      new UploadRequestError(0, "no answer", { reason: STALLED_REASON }),
    ];
    const seen: string[] = [];
    const task = new ModelUploadTask(
      target,
      a.server.session(),
      blobs([{ path: "f0", size: 8, created: false, offset: 0 }]),
      {
        api: a.server.api,
        limiter,
        chunkBytes: 4,
        retryDelaysS: [1],
        pollMs: 10,
        progressThrottleMs: 0,
        sleep: async () => {
          const s = task.getState();
          if (s.phase === "uploading") {
            seen.push(`${s.files[0].state}:${s.retrying}`);
            const release = await limiter.acquire();
            seen.push("slot free");
            release();
          }
        },
      },
    );

    await task.start();

    expect(seen).toEqual(["retrying:true", "slot free"]);
    expect(task.getState().phase).toBe("completed");
    expect(
      a.server.calls.filter((c) => /^(create|head|patch)/.test(c)),
    ).toEqual(["create:f0", "patch:0@0", "head:0", "patch:0@0", "patch:0@4"]);
  });

  it("releases a slot while a file waits on a busy server", async () => {
    const limiter = new UploadLimiter(1);
    const a = run(fresh([8]), {}, limiter);
    a.server.fail.patchFile = [
      new UploadRequestError(503, "busy", {
        reason: "too_many_uploads",
        retryAfterS: 1,
      }),
    ];
    let slotFreeDuringWait = false;
    const task = new ModelUploadTask(
      target,
      a.server.session(),
      blobs([{ path: "f0", size: 8, created: false, offset: 0 }]),
      {
        api: a.server.api,
        limiter,
        chunkBytes: 4,
        retryDelaysS: [1],
        pollMs: 10,
        progressThrottleMs: 0,
        sleep: async () => {
          const release = await limiter.acquire();
          slotFreeDuringWait = true;
          release();
        },
      },
    );

    await task.start();

    expect(slotFreeDuringWait).toBe(true);
    expect(task.getState().phase).toBe("completed");
  });
});

const slowRead = () =>
  new UploadRequestError(503, "slow", {
    reason: "storage_slow",
    retryAfterS: 5,
  });

/** A sleep that only ends when its signal aborts. */
const sleepUntilAbort = (_ms: number, signal?: AbortSignal) =>
  new Promise<void>((_, reject) => {
    signal?.addEventListener("abort", () => reject(new UploadAbortedError()), {
      once: true,
    });
  });

describe("reading the session on resume", () => {
  it("waits out slow status reads without using the retries", async () => {
    const { server, task, state } = run(fresh([8]));
    server.fail.patchFile = [netErr(), netErr(), netErr()];
    await task.start();
    expect(state().phase).toBe("failed");

    // More slow answers than the retry budget of two.
    server.fail.get = Array.from({ length: 6 }, slowRead);
    delays.length = 0;
    await task.resume();

    expect(state().phase).toBe("completed");
    expect(delays.slice(0, 6)).toEqual([5000, 5000, 5000, 5000, 5000, 5000]);
  });

  it("retries network errors on the retry delays, then stops", async () => {
    const ok = run(fresh([8]));
    ok.server.fail.get = [netErr(), netErr()];
    await ok.task.start();

    expect(ok.state().phase).toBe("completed");
    expect(delays.slice(0, 2)).toEqual([1000, 3000]);

    const down = run(fresh([8]));
    down.server.fail.get = [netErr(), netErr(), netErr()];
    await down.task.start();

    expect(down.state().phase).toBe("failed");
    expect(down.state().failure).toMatchObject({
      stage: "upload",
      failure: { kind: "network" },
    });
  });

  it("stops waiting when the user pauses or cancels", async () => {
    for (const action of ["pause", "cancel"] as const) {
      const server = fakeServer(fresh([8]));
      server.fail.get = [slowRead()];
      const task = new ModelUploadTask(target, server.session(), [], {
        api: server.api,
        limiter: new UploadLimiter(3),
        sleep: sleepUntilAbort,
        progressThrottleMs: 0,
      });

      const started = task.start();
      await Promise.resolve();
      await Promise.resolve();
      if (action === "pause") task.pause();
      else await task.cancel();
      await started;

      expect(task.getState().phase).toBe(
        action === "pause" ? "paused" : "cancelled",
      );
      expect(server.calls.filter((c) => c === "get")).toHaveLength(1);
    }
  });
});

describe("readSession", () => {
  it("waits on a busy server per its Retry-After", async () => {
    const server = fakeServer(fresh([4]));
    server.fail.get = [
      new UploadRequestError(503, "busy", {
        reason: "too_many_uploads",
        retryAfterS: 7,
      }),
      new UploadRequestError(503, "slow", { reason: "storage_slow" }),
    ];
    delays.length = 0;

    const session = await readSession(server.api, target, "s1", undefined, {
      sleep,
      retryDelaysS: [],
    });

    expect(session.id).toBe("s1");
    expect(delays).toEqual([7000, 5000]);
  });

  it("does not retry a refusal", async () => {
    const server = fakeServer(fresh([4]));
    server.fail.get = [new UploadRequestError(403, "forbidden")];

    await expect(
      readSession(server.api, target, "s1", undefined, { sleep }),
    ).rejects.toThrow("forbidden");
    expect(server.calls).toEqual(["get"]);
  });
});
