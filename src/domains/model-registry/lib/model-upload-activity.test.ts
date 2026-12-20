// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  reportUploadActivity,
  showTask,
  uploadActivity,
  uploadActivityDetail,
} from "@/domains/model-registry/lib/model-upload-activity";
import type {
  ModelUploadTask,
  UploadTaskState,
} from "@/domains/model-registry/lib/model-upload-task";
import { makeTaskState } from "@/domains/model-registry/testing/builders";
import { createActivityStore } from "@/foundation/lib/activity";

/** A task whose state the test sets. */
function fakeTask(initial: Partial<UploadTaskState> = {}) {
  let state = makeTaskState(initial);
  const listeners = new Set<() => void>();
  const task = {
    target: { workspace: "ws", registry: "nfs" },
    getState: () => state,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    pause: vi.fn(),
    resume: vi.fn(async () => {}),
    cancel: vi.fn(async () => {}),
    completeAgain: vi.fn(async () => {}),
  };
  const set = (patch: Partial<UploadTaskState>) => {
    state = { ...state, ...patch };
    for (const l of listeners) l();
  };
  return { task: task as unknown as ModelUploadTask, raw: task, set };
}

const gone = {
  stage: "upload" as const,
  failure: { kind: "gone" as const, detail: "", problems: [], references: [] },
};
const network = {
  stage: "upload" as const,
  failure: {
    kind: "network" as const,
    detail: "",
    problems: [],
    references: [],
  },
};

afterEach(() => {
  vi.useRealTimers();
});

describe("uploadActivity status", () => {
  it.each([
    [{ phase: "uploading" }, "running"],
    [{ phase: "uploading", waiting: true }, "waiting"],
    [{ phase: "paused" }, "paused"],
    [{ phase: "completing" }, "running"],
    [{ phase: "cancelling" }, "running"],
    [{ phase: "completed" }, "succeeded"],
    [{ phase: "failed" }, "failed"],
    [{ phase: "cancelled" }, "canceled"],
  ] as const)("%o is %s", (patch, expected) => {
    expect(uploadActivity(fakeTask(patch).task).status).toBe(expected);
  });
});

describe("uploadActivityDetail", () => {
  it.each<[string, Partial<UploadTaskState>, string | undefined]>([
    ["transferring", {}, "50 B/s · About 18 s left."],
    [
      "waiting for a retry",
      { waiting: true, retrying: true },
      "The connection was interrupted. The upload retries automatically.",
    ],
    [
      "waiting for the server",
      { waiting: true },
      "The server is busy. The upload continues when the server is ready.",
    ],
    ["paused", { phase: "paused" }, "100 B of 1000 B (10%)"],
    [
      "paused after a failed cancel",
      { phase: "paused", failure: network },
      "The server could not be reached. Check the connection and retry.",
    ],
    [
      "hashing",
      {
        phase: "completing",
        completion: { step: "hashing", hashBytes: 10, hashedBytes: 5 },
      },
      "The server is computing checksums: 5 B of 10 B.",
    ],
    [
      "completed",
      {
        phase: "completed",
        result: { name: "qwen", version: "v2", warnings: [] },
      },
      "The model is published as qwen:v2.",
    ],
    [
      "failed",
      { phase: "failed", failure: gone },
      "The upload no longer exists on the server. It may have been cancelled or cleaned up after a day without activity. Start a new upload.",
    ],
    ["cancelling", { phase: "cancelling" }, "Cancelling"],
    ["cancelled", { phase: "cancelled" }, undefined],
  ])("%s", (_name, patch, expected) => {
    expect(uploadActivityDetail(makeTaskState(patch))).toBe(expected);
  });
});

describe("uploadActivity", () => {
  it("weighs progress by bytes and links to the dialog at the task", () => {
    const { task } = fakeTask();
    const item = uploadActivity(task);

    expect(item).toMatchObject({
      id: "model-upload:s1",
      progress: 10,
      weight: 1000,
      href: "/ws/model-registries/show/nfs?upload=s1",
    });
  });

  it("links a published model to its drawer", () => {
    const { task } = fakeTask({
      phase: "completed",
      result: { name: "qwen", version: "v1", warnings: [] },
    });

    expect(uploadActivity(task).href).toBe(
      "/ws/model-registries/show/nfs?model=qwen&version=v1",
    );
  });

  it("offers what the task supports in each state", () => {
    const { task, raw, set } = fakeTask();
    const actions = () => uploadActivity(task).actions ?? [];

    expect(actions().map((a) => !!a.confirm)).toEqual([false, true]);
    actions()[0].onSelect();
    expect(raw.pause).toHaveBeenCalled();

    set({ phase: "paused" });
    actions()[0].onSelect();
    expect(raw.resume).toHaveBeenCalledOnce();

    set({ phase: "failed", failure: network });
    expect(actions()).toHaveLength(2);
    actions()[0].onSelect();
    expect(raw.resume).toHaveBeenCalledTimes(2);

    set({ phase: "failed", failure: gone });
    expect(actions()).toEqual([]);

    set({ phase: "completing", failure: null });
    expect(actions()).toEqual([]);
  });
});

describe("reportUploadActivity", () => {
  it("merges progress within a second and reports state changes at once", () => {
    vi.useFakeTimers();
    const store = createActivityStore({ onEnded: vi.fn() });
    const upsert = vi.spyOn(store, "upsert");
    const { task, set } = fakeTask();

    const stop = reportUploadActivity(task, { store, now: Date.now });
    expect(upsert).toHaveBeenCalledTimes(1);

    set({ percent: 20 });
    set({ percent: 30 });
    expect(upsert).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().inProgress[0].progress).toBe(30);

    set({ phase: "paused" });
    expect(upsert).toHaveBeenCalledTimes(3);

    stop();
    set({ phase: "uploading" });
    vi.advanceTimersByTime(1000);
    expect(upsert).toHaveBeenCalledTimes(3);
  });

  it("removes the item when stopped with drop", () => {
    const store = createActivityStore({ onEnded: vi.fn() });
    const { task } = fakeTask();

    reportUploadActivity(task, { store })();
    expect(store.getSnapshot().inProgress).toHaveLength(1);

    reportUploadActivity(task, { store })({ drop: true });
    expect(store.getSnapshot().inProgress).toEqual([]);
  });

  it("shows no toast for a task its open dialog shows", () => {
    const onEnded = vi.fn();
    const store = createActivityStore({ onEnded });
    const a = fakeTask();
    const b = fakeTask({ id: "s2" });
    reportUploadActivity(a.task, { store });
    reportUploadActivity(b.task, { store });

    const hide = showTask(a.task);
    a.set({ phase: "failed", failure: network });
    hide();
    b.set({ phase: "failed", failure: network });

    expect(onEnded.mock.calls.map(([item]) => item.id)).toEqual([
      "model-upload:s2",
    ]);
  });
});
