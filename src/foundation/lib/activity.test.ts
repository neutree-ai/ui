import { describe, expect, it, vi } from "vitest";
import {
  type ActivityInput,
  createActivityStore,
  overallProgress,
  RECENT_LIMIT,
} from "@/foundation/lib/activity";

function setup() {
  let t = 0;
  const onEnded = vi.fn();
  const store = createActivityStore({ now: () => ++t, onEnded });
  const upsert = (id: string, patch: Partial<ActivityInput> = {}) =>
    store.upsert({ id, title: id, status: "running", ...patch });
  const ids = () => {
    const { inProgress, recent } = store.getSnapshot();
    return {
      inProgress: inProgress.map((a) => a.id),
      recent: recent.map((a) => a.id),
    };
  };
  return { store, upsert, ids, onEnded };
}

describe("activity store", () => {
  it("keeps running and waiting tasks in start order and ended ones newest first", () => {
    const { upsert, ids } = setup();
    upsert("a");
    upsert("b", { status: "waiting" });
    upsert("c");
    upsert("a", { status: "succeeded" });
    upsert("c", { status: "canceled" });
    upsert("b", { progress: 40 });

    expect(ids()).toEqual({ inProgress: ["b"], recent: ["c", "a"] });
  });

  it("notifies once per end, only for succeeded or failed, unless suppressed", () => {
    const { upsert, onEnded } = setup();
    upsert("a");
    upsert("a", { status: "failed" });
    upsert("a", { status: "failed", detail: "again" });
    upsert("b");
    upsert("b", { status: "canceled" });
    upsert("c", { notify: false });
    upsert("c", { status: "succeeded", notify: false });

    expect(onEnded.mock.calls.map(([item]) => item.id)).toEqual(["a"]);
  });

  it("moves a retried task back to in progress and notifies its next end", () => {
    const { upsert, ids, onEnded } = setup();
    upsert("a");
    upsert("a", { status: "failed" });
    upsert("a");

    expect(ids()).toEqual({ inProgress: ["a"], recent: [] });

    upsert("a", { status: "succeeded" });
    expect(onEnded).toHaveBeenCalledTimes(2);
  });

  it(`keeps the newest ${RECENT_LIMIT} ended tasks`, () => {
    const { upsert, ids } = setup();
    for (let i = 0; i <= RECENT_LIMIT; i++)
      upsert(`t${i}`, { status: "succeeded" });

    expect(ids().recent).toHaveLength(RECENT_LIMIT);
    expect(ids().recent).not.toContain("t0");
  });

  it("counts ends while closed and opens at a task from its notice", () => {
    const { store, upsert, onEnded } = setup();
    upsert("a");
    upsert("a", { status: "succeeded" });
    upsert("b");
    upsert("b", { status: "failed" });

    expect(store.getSnapshot().unseen).toEqual({ count: 2, failed: true });

    const [, show] = onEnded.mock.calls[1];
    show();

    expect(store.getCenter()).toEqual({ open: true, focusId: "b" });
    expect(store.getSnapshot().unseen).toEqual({ count: 0, failed: false });
  });

  it("keeps a paused task in progress without ending it", () => {
    const { upsert, ids, onEnded } = setup();
    upsert("a");
    upsert("a", { status: "paused" });

    expect(ids()).toEqual({ inProgress: ["a"], recent: [] });
    expect(onEnded).not.toHaveBeenCalled();
  });

  it("lists attention items first, apart from progress and ends", () => {
    const { store, upsert, ids, onEnded } = setup();
    upsert("a", { status: "attention" });
    upsert("b");
    upsert("c", { status: "attention" });

    expect(store.getSnapshot().needsAction.map((x) => x.id)).toEqual([
      "a",
      "c",
    ]);
    expect(ids()).toEqual({ inProgress: ["b"], recent: [] });

    upsert("a", { status: "running" });
    upsert("c", { status: "succeeded" });
    expect(store.getSnapshot().needsAction).toEqual([]);
    expect(ids()).toEqual({ inProgress: ["b", "a"], recent: ["c"] });
    expect(onEnded).toHaveBeenCalledOnce();
    expect(store.getSnapshot().unseen.count).toBe(1);
  });

  it("removes a task", () => {
    const { store, upsert, ids } = setup();
    upsert("a");
    store.remove("a");

    expect(ids()).toEqual({ inProgress: [], recent: [] });
  });

  it("keeps feeds apart from tasks, in first-set order, without empty ones", () => {
    const { store, ids } = setup();
    const feed = (total: number) => ({
      title: "",
      total,
      label: "",
      items: [],
    });
    store.setFeed("a", feed(2));
    store.setFeed("b", feed(1));
    store.setFeed("c", feed(0));
    store.setFeed("a", feed(3));
    const feedTotals = () =>
      store.getSnapshot().feeds.map((f) => [f.id, f.total]);

    expect(feedTotals()).toEqual([
      ["a", 3],
      ["b", 1],
    ]);
    expect(ids()).toEqual({ inProgress: [], recent: [] });
    expect(store.getSnapshot().unseen.count).toBe(0);

    store.setFeed("a", null);
    expect(feedTotals()).toEqual([["b", 1]]);
  });
});

describe("overallProgress", () => {
  const item = (progress?: number, weight?: number) =>
    ({
      id: "x",
      title: "x",
      status: "running",
      progress,
      weight,
      startedAt: 0,
    }) as const;

  it.each([
    { items: [], expected: null },
    { items: [item()], expected: null },
    { items: [item(62), item(18), item()], expected: 40 },
    { items: [item(150), item(-5)], expected: 50 },
    // 90% of 9 GB and 0% of 1 GB is 81% of the bytes.
    { items: [item(90, 9), item(0, 1)], expected: 81 },
    { items: [item(90, 9), item(0)], expected: 45 },
  ])("$expected", ({ items, expected }) => {
    expect(overallProgress([...items])).toBe(expected);
  });
});
