// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetUpload } from "@/domains/model-registry/lib/model-upload-store";
import { reportUnfinishedUploads } from "@/domains/model-registry/lib/model-upload-unfinished-activity";
import { remember as rememberUpload } from "@/domains/model-registry/testing/builders";
import { createActivityStore } from "@/foundation/lib/activity";

const held = new Set<string>();
const report = (workspace: string | null) => {
  const store = createActivityStore({ onEnded: vi.fn() });
  const stop = reportUnfinishedUploads(workspace, {
    store,
    held: () => held,
  });
  return { store, stop };
};

const remember = (workspace: string, registry: string, id: string) =>
  rememberUpload({ workspace, registry }, { id });

describe("reportUnfinishedUploads", () => {
  beforeEach(() => held.clear());

  it("lists the workspace's remembered uploads across registries, except held ones", () => {
    remember("default", "nfs", "v1");
    remember("default", "s3", "v2");
    remember("default", "s3", "v3");
    remember("other", "nfs", "v4");
    held.add("v3");
    const { store, stop } = report("default");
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
    const { store } = report(null);

    expect(store.getSnapshot().needsAction.map((a) => a.title)).toEqual([
      "Upload qwen:v1",
      "Upload qwen:v2",
    ]);
  });

  it("follows records this tab forgets and other tabs change", () => {
    remember("default", "nfs", "v1");
    const { store, stop } = report("default");
    const titles = () => store.getSnapshot().needsAction.map((a) => a.title);

    forgetUpload(
      { workspace: "default", registry: "nfs" },
      { id: "v1", name: "qwen", version: "v1" },
    );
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
