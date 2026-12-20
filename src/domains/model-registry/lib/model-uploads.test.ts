// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classifyFailure } from "@/domains/model-registry/lib/model-upload";
import {
  STALLED_REASON,
  sessionLockTimeoutMs,
  UPLOAD_ANSWER_MS,
  UPLOAD_STALL_MS,
  UploadAbortedError,
  UploadRequestError,
  uploadApi,
} from "@/domains/model-registry/lib/model-uploads";

const target = { workspace: "default", registry: "nfs" };

/** An XHR whose network the test drives: `progress`, `sent`, `answer`. */
class FakeXhr {
  static last: FakeXhr | null = null;

  status = 0;
  statusText = "";
  responseText = "";
  aborted = false;
  upload: {
    onprogress: ((e: { loaded: number }) => void) | null;
    onload: (() => void) | null;
  } = { onprogress: null, onload: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  private headers: Record<string, string> = {};

  constructor() {
    FakeXhr.last = this;
  }

  open() {}
  setRequestHeader() {}
  send() {}
  getResponseHeader(name: string) {
    return this.headers[name] ?? null;
  }
  abort() {
    if (this.aborted) return;
    this.aborted = true;
    this.onabort?.();
  }
  progress(loaded: number) {
    this.upload.onprogress?.({ loaded });
  }
  sent() {
    this.upload.onload?.();
  }
  answer(offset: number) {
    this.status = 204;
    this.headers["Upload-Offset"] = String(offset);
    this.onload?.();
  }
}

/** A fetch that never answers until its signal ends. */
function hangingFetch() {
  return vi.fn(
    (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        );
      }),
  );
}

function patch(signal: AbortSignal, onProgress = () => {}) {
  const blob = new Blob([new Uint8Array(1000)]);
  return uploadApi.patchFile(target, "s1", 0, 0, blob, signal, onProgress);
}

async function stalled(p: Promise<unknown>): Promise<UploadRequestError> {
  const err = await p.catch((e: unknown) => e);
  expect(err).toBeInstanceOf(UploadRequestError);
  expect((err as UploadRequestError).reason).toBe(STALLED_REASON);
  return err as UploadRequestError;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("patchFile stall timeout", () => {
  it("gives up a PATCH that sends nothing, as a retryable failure", async () => {
    const p = patch(new AbortController().signal);
    const err = stalled(p);

    await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS);

    const e = await err;
    expect(e.status).toBe(0);
    expect(classifyFailure(e)).toBe("retry");
    expect(FakeXhr.last?.aborted).toBe(true);
  });

  it("keeps a slow PATCH that makes progress", async () => {
    const p = patch(new AbortController().signal);
    const xhr = FakeXhr.last as FakeXhr;

    for (let i = 1; i <= 5; i++) {
      await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS - 1000);
      xhr.progress(i * 100);
    }
    xhr.answer(1000);

    await expect(p).resolves.toBe(1000);
    expect(xhr.aborted).toBe(false);
  });

  it("gives up a PATCH that stops making progress", async () => {
    const p = patch(new AbortController().signal);
    const err = stalled(p);

    await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS - 1000);
    FakeXhr.last?.progress(500);
    await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS - 1);
    expect(FakeXhr.last?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    await err;
  });

  it("waits longer for the answer once the body is sent", async () => {
    const p = patch(new AbortController().signal);
    const xhr = FakeXhr.last as FakeXhr;

    xhr.progress(1000);
    xhr.sent();
    await vi.advanceTimersByTimeAsync(UPLOAD_ANSWER_MS - 1000);
    expect(xhr.aborted).toBe(false);
    xhr.answer(1000);
    await expect(p).resolves.toBe(1000);

    const q = patch(new AbortController().signal);
    const err = stalled(q);
    FakeXhr.last?.sent();
    await vi.advanceTimersByTimeAsync(UPLOAD_ANSWER_MS);
    await err;
  });

  it("reports the caller's abort as an abort, and stops the timer", async () => {
    const ctrl = new AbortController();
    const p = patch(ctrl.signal);

    ctrl.abort();
    await expect(p).rejects.toBeInstanceOf(UploadAbortedError);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops the timer when the PATCH is answered", async () => {
    const p = patch(new AbortController().signal);
    FakeXhr.last?.answer(1000);

    await expect(p).resolves.toBe(1000);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("request timeouts", () => {
  it("gives up a status read that gets no answer", async () => {
    vi.stubGlobal("fetch", hangingFetch());
    const err = stalled(uploadApi.get(target, "s1"));

    await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS);
    expect(classifyFailure(await err)).toBe("retry");
  });

  it("gives up a tus HEAD that gets no answer", async () => {
    vi.stubGlobal("fetch", hangingFetch());
    const err = stalled(
      uploadApi.fileOffset(target, "s1", 0, new AbortController().signal),
    );

    await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS);
    await err;
  });

  it("reports the caller's abort of a request as an abort", async () => {
    vi.stubGlobal("fetch", hangingFetch());
    const ctrl = new AbortController();
    const p = uploadApi.createFile(
      target,
      "s1",
      { path: "a", size: 1 },
      ctrl.signal,
    );

    ctrl.abort();
    await expect(p).rejects.toBeInstanceOf(UploadAbortedError);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives up a status read whose body stops arriving", async () => {
    // Headers arrive; the body ends only with the request's signal.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => ({
        ok: true,
        status: 200,
        json: () =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            );
          }),
      })),
    );
    const err = stalled(uploadApi.get(target, "s1"));

    await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS);
    expect(classifyFailure(await err)).toBe("retry");
  });

  it("retries a status read whose body breaks off", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => {
          throw new TypeError("network error");
        },
      })),
    );
    const err = await uploadApi.get(target, "s1").catch((e: unknown) => e);

    expect(err).toBeInstanceOf(UploadRequestError);
    expect((err as UploadRequestError).status).toBe(0);
    expect(classifyFailure(err)).toBe("retry");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives complete the time the server may take for the session's locks", async () => {
    vi.stubGlobal("fetch", hangingFetch());
    const err = stalled(uploadApi.complete(target, "s1", false, 40));

    expect(sessionLockTimeoutMs(40)).toBe(UPLOAD_STALL_MS + 3 * 20_000);
    await vi.advanceTimersByTimeAsync(sessionLockTimeoutMs(40) - 1);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    await err;
  });
});
