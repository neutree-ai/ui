// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  readUnfinishedUploads,
  rememberedUploads,
} from "@/domains/model-registry/lib/model-upload-store";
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

const remember = (...ids: string[]) =>
  localStorage.setItem(
    "neutree:model-uploads:default/nfs",
    JSON.stringify(
      ids.map((id) => ({ id, name: "qwen", version: "v1", root: "qwen" })),
    ),
  );

describe("readUnfinishedUploads", () => {
  // Storage of its own: newer Node versions shadow jsdom's localStorage.
  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => {
    const items = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => items.set(k, v),
      removeItem: (k: string) => items.delete(k),
    });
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
