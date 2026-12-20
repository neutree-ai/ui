// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  anyTaskActive,
  discardUpload,
  dismissTask,
  readUnfinishedUploads,
  rememberedUploads,
  rememberedUploadsIn,
  startTask,
  tasksFor,
  UploadBusyError,
  unfinishedConflict,
  uploadBusy,
} from "@/domains/model-registry/lib/model-upload-store";
import type { ModelUploadTask } from "@/domains/model-registry/lib/model-upload-task";
import {
  UploadAbortedError,
  type UploadApi,
  UploadRequestError,
} from "@/domains/model-registry/lib/model-uploads";
import {
  fakeUploadServer,
  freshUploadFiles,
  makeUnfinishedUpload,
  makeUploadSession,
  remember,
  uploadBlobs,
} from "@/domains/model-registry/testing/builders";

const target = { workspace: "default", registry: "nfs" };

/** Answers each session's status reads from its own queue of errors, then
 * with the session. */
function fakeApi(errors: Record<string, Error[]>) {
  const reads: string[] = [];
  const api = {
    async get(_t, id) {
      reads.push(id);
      const err = errors[id]?.shift();
      if (err) throw err;
      return makeUploadSession({ id });
    },
  } as UploadApi;
  return { api, reads };
}

const ids = () => rememberedUploads(target).map((u) => u.id);

describe("remembered uploads", () => {
  it("reads one record per model version, by registry or by workspace", () => {
    remember(target, { id: "v1" });
    remember(target, { id: "v2" });
    remember({ workspace: "default", registry: "s3" }, { id: "v3" });
    remember({ workspace: "other", registry: "nfs" }, { id: "v4" });
    localStorage.setItem("neutree:model-uploads:default/nfs/x/y", "not json");

    expect(ids()).toEqual(["v1", "v2"]);
    expect(rememberedUploadsIn("default").map((r) => r.upload.id)).toEqual([
      "v1",
      "v2",
      "v3",
    ]);
    expect(rememberedUploadsIn(null)).toHaveLength(4);
  });
});

describe("unfinishedConflict", () => {
  it("finds a remembered session of the same version until the server's list says otherwise", () => {
    remember(target, { id: "v1" });
    remember(target, { id: "v2" });
    const confirmed = [makeUnfinishedUpload({ id: "v2", version: "v2" })];

    expect(unfinishedConflict(target, "Qwen", "V1", undefined)?.id).toBe("v1");
    expect(unfinishedConflict(target, "qwen", "v3", undefined)).toBeNull();
    expect(unfinishedConflict(target, "qwen", "", undefined)).toBeNull();
    // The server no longer has v1; v2 is still unfinished.
    expect(unfinishedConflict(target, "qwen", "v1", confirmed)).toBeNull();
    expect(unfinishedConflict(target, "qwen", "v2", confirmed)?.id).toBe("v2");
  });
});

describe("readUnfinishedUploads", () => {
  it("waits out a slow or busy server and forgets sessions it no longer has", async () => {
    remember(target, { id: "a" });
    remember(target, { id: "b" });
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

    const found = await readUnfinishedUploads(api, target, {
      sleep: async (ms) => {
        waits.push(ms);
      },
      retryDelaysS: [1],
    });

    expect(found.map((u) => u.session.id)).toEqual(["a"]);
    expect(waits).toEqual([5000, 2000, 1000]);
    expect(reads.filter((id) => id === "a")).toHaveLength(4);
    expect(ids()).toEqual(["a"]);
  });

  it("does not read sessions a task holds", async () => {
    remember(target, { id: "a" });
    remember(target, { id: "b" });
    const { api, reads } = fakeApi({});

    const found = await readUnfinishedUploads(api, target, {
      held: new Set(["a"]),
    });

    expect(found.map((u) => u.session.id)).toEqual(["b"]);
    expect(reads).toEqual(["b"]);
  });

  it("stops waiting when aborted", async () => {
    remember(target, { id: "a" });
    const { api } = fakeApi({
      a: [new UploadRequestError(503, "slow", { reason: "storage_slow" })],
    });
    const abort = new AbortController();
    let waiting: () => void = () => {};
    const waited = new Promise<void>((resolve) => {
      waiting = resolve;
    });

    const read = readUnfinishedUploads(api, target, {
      signal: abort.signal,
      sleep: (_ms, signal) =>
        new Promise((_, reject) => {
          waiting();
          signal?.addEventListener("abort", () =>
            reject(new UploadAbortedError()),
          );
        }),
    });
    await waited;
    abort.abort();

    await expect(read).rejects.toBeInstanceOf(UploadAbortedError);
    expect(ids()).toEqual(["a"]);
  });
});

describe("discardUpload", () => {
  it.each([
    { answer: null, forgotten: true },
    { answer: new UploadRequestError(404, "gone"), forgotten: true },
    { answer: new UploadRequestError(409, "busy"), forgotten: false },
  ])(
    "server answers $answer.status -> forgotten: $forgotten",
    async ({ answer, forgotten }) => {
      remember(target, { id: "a" });
      const remove = vi.fn(async () => {
        if (answer) throw answer;
      });
      const api = { remove } as unknown as UploadApi;

      const discard = discardUpload(
        api,
        target,
        { id: "a", name: "qwen", version: "a" },
        3,
      );

      if (forgotten) await discard;
      else await expect(discard).rejects.toBe(answer);
      expect(remove).toHaveBeenCalledWith(target, "a", 3);
      expect(ids()).toEqual(forgotten ? [] : ["a"]);
    },
  );
});

const completed = (task: ModelUploadTask) =>
  new Promise<void>((resolve) => {
    const check = () => {
      if (task.getState().phase === "completed") resolve();
    };
    task.subscribe(check);
    check();
  });

/** Starts a task on its own server; its files are `sizes`. */
function start(
  id: string,
  version: string,
  sizes: number[],
  onCompleted?: () => void,
) {
  const files = freshUploadFiles(sizes);
  const server = fakeUploadServer(files, {
    id,
    version,
    completion: ["completed"],
  });
  return startTask(target, server.session(), uploadBlobs(files), "qwen", {
    api: server.api,
    sleep: async () => {},
    onCompleted,
  });
}

describe("startTask", () => {
  afterEach(() => {
    for (const task of tasksFor(target)) dismissTask(task);
    vi.restoreAllMocks();
  });

  it("remembers the session while it runs and forgets it once published", async () => {
    const onCompleted = vi.fn();
    const task = start("a", "v1", [4], onCompleted);

    expect(tasksFor(target)).toEqual([task]);
    expect(ids()).toEqual(["a"]);

    await completed(task);

    expect(ids()).toEqual([]);
    expect(onCompleted).toHaveBeenCalledOnce();
    expect(onCompleted).toHaveBeenCalledWith(target);
  });

  it("refuses a second task for a model version that is still held", () => {
    const first = start("a", "v1", [4]);
    first.pause();

    expect(uploadBusy(target, "qwen", "v1")).toBe(true);
    // The server stores name and version lowercased.
    expect(uploadBusy(target, "Qwen", "V1")).toBe(true);
    expect(uploadBusy(target, "qwen", "v2")).toBe(false);
    expect(() => start("b", "v1", [4])).toThrow(UploadBusyError);
    expect(() => start("b", "V1", [4])).toThrow(UploadBusyError);
    expect(tasksFor(target)).toEqual([first]);
  });

  it("warns before unload while a task runs, on any page", () => {
    const unload = () => {
      const e = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    };
    const task = start("a", "v1", [4]);

    expect(anyTaskActive()).toBe(true);
    expect(unload()).toBe(true);

    task.pause();

    expect(anyTaskActive()).toBe(false);
    expect(unload()).toBe(false);
  });
});
