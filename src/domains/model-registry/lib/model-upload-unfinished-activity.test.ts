// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetUpload } from "@/domains/model-registry/lib/model-upload-store";
import { reportUnfinishedUploads } from "@/domains/model-registry/lib/model-upload-unfinished-activity";
import { createActivityStore } from "@/foundation/lib/activity";

const held = new Set<string>();

vi.mock("@/domains/model-registry/lib/model-upload-store", async (actual) => ({
  ...(await actual<
    typeof import("@/domains/model-registry/lib/model-upload-store")
  >()),
  heldSessions: () => held,
}));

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
}

const remember = (ws: string, registry: string, id: string, name = "qwen") =>
  localStorage.setItem(
    `neutree:model-uploads:${ws}/${registry}/${name}/${id}`,
    JSON.stringify({ id, name, version: id, root: name }),
  );

describe("reportUnfinishedUploads", () => {
  beforeEach(() => {
    stubStorage();
    held.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("lists the workspace's remembered uploads across registries, except held ones", () => {
    remember("default", "nfs", "v1");
    remember("default", "s3", "v2");
    remember("default", "s3", "v3");
    remember("other", "nfs", "v4");
    // The earlier per-registry list is not a session.
    localStorage.setItem("neutree:model-uploads:default/nfs", "[]");
    held.add("v3");
    const store = createActivityStore({ onEnded: vi.fn() });

    const stop = reportUnfinishedUploads("default", { store });
    const { needsAction, inProgress, recent, unseen } = store.getSnapshot();

    expect(
      needsAction.map((a) => [a.title, a.status, a.detail, a.href]),
    ).toEqual([
      [
        "Upload qwen:v1",
        "attention",
        "Registry: nfs",
        "/default/model-registries/show/nfs",
      ],
      [
        "Upload qwen:v2",
        "attention",
        "Registry: s3",
        "/default/model-registries/show/s3",
      ],
    ]);
    expect(inProgress).toEqual([]);
    expect(recent).toEqual([]);
    expect(unseen.count).toBe(0);

    stop();
    expect(store.getSnapshot().needsAction).toEqual([]);
  });

  it("lists every workspace when none is chosen", () => {
    remember("default", "nfs", "v1");
    remember("other", "nfs", "v2");
    const store = createActivityStore({ onEnded: vi.fn() });

    reportUnfinishedUploads(null, { store });

    expect(store.getSnapshot().needsAction.map((a) => a.title)).toEqual([
      "Upload qwen:v1",
      "Upload qwen:v2",
    ]);
  });

  it("follows records this tab forgets and other tabs change", () => {
    remember("default", "nfs", "v1");
    const store = createActivityStore({ onEnded: vi.fn() });
    const titles = () => store.getSnapshot().needsAction.map((a) => a.title);
    const stop = reportUnfinishedUploads("default", { store });

    forgetUpload({ workspace: "default", registry: "nfs" }, "v1");
    expect(titles()).toEqual([]);

    remember("default", "nfs", "v2");
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: "neutree:model-uploads:default/nfs/qwen/v2",
      }),
    );
    expect(titles()).toEqual(["Upload qwen:v2"]);

    stop();
    remember("default", "nfs", "v3");
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(titles()).toEqual([]);
  });
});
