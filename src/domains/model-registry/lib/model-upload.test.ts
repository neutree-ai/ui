// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  classifyFailure,
  completionStepKey,
  formatDuration,
  manifestOf,
  matchSessionFiles,
  percent,
  pickedDirectoryError,
  planFile,
  readPickedDirectory,
  registryHref,
  secondsLeft,
  sessionFailure,
  sessionProgress,
  shownTask,
  uploadControls,
  uploadEntryPoint,
  uploadFailure,
  uploadFailureView,
  uploadingSummary,
  uploadSpeed,
  visibleFiles,
} from "@/domains/model-registry/lib/model-upload";
import {
  parseUploadError,
  tusMetadata,
  UploadRequestError,
} from "@/domains/model-registry/lib/model-uploads";
import {
  makeNfsRegistry,
  makeTaskState,
  makeUploadSession,
  pickedFile,
} from "@/domains/model-registry/testing/builders";

describe("uploadEntryPoint", () => {
  it.each([
    { url: "nfs://h:/srv", canPush: true, kind: "available" },
    { url: "file:///data", canPush: true, kind: "available" },
    { url: "NFS://h:/srv", canPush: true, kind: "available" },
    { url: "nfs://h:/srv", canPush: false, kind: "hidden" },
    { url: "nfs://h:/srv", canPush: undefined, kind: "hidden" },
    { url: "https://huggingface.co", canPush: true, kind: "hidden" },
    {
      url: "nfs://h:/srv",
      phase: "Failed",
      canPush: true,
      kind: "registryUnavailable",
    },
  ])(
    "$url phase=$phase push=$canPush -> $kind",
    ({ url, phase, canPush, kind }) => {
      expect(
        uploadEntryPoint(makeNfsRegistry({ url, phase }), canPush).kind,
      ).toBe(kind);
    },
  );

  it("is hidden for a registry that is not BentoML", () => {
    expect(
      uploadEntryPoint(makeNfsRegistry({ type: "hugging-face" }), true).kind,
    ).toBe("hidden");
  });
});

describe("readPickedDirectory", () => {
  it("strips the picked directory, skips reserved directories and sorts", () => {
    const dir = readPickedDirectory([
      pickedFile("qwen/model.safetensors", 10),
      pickedFile("qwen/.cache/huggingface/x.lock", 1),
      pickedFile("qwen/config.json", 2),
      pickedFile("qwen/.neutree/checksums", 1),
      pickedFile("qwen/sub/.cache/kept", 3),
    ]);

    expect(dir?.root).toBe("qwen");
    expect(dir?.files.map((f) => f.path)).toEqual([
      "config.json",
      "model.safetensors",
      "sub/.cache/kept",
    ]);
    expect(dir?.skipped).toHaveLength(2);
    expect(dir?.totalBytes).toBe(15);
  });

  it("refuses a directory with nothing to upload", () => {
    const dir = readPickedDirectory([pickedFile("m/.cache/a", 1)]);

    expect(dir && pickedDirectoryError(dir)).toBe(
      "model_registries.upload.validation.empty",
    );
    expect(readPickedDirectory([])).toBeNull();
  });
});

describe("matchSessionFiles", () => {
  const session = {
    files: [
      {
        index: 0,
        path: "a",
        size: 1,
        created: true,
        offset: 1,
        complete: true,
      },
      {
        index: 1,
        path: "b/c",
        size: 2,
        created: false,
        offset: 0,
        complete: false,
      },
    ],
  };

  it.each([
    {
      files: [
        ["m/b/c", 2],
        ["m/a", 1],
      ],
      result: { order: ["a", "c"] },
    },
    {
      files: [
        ["m/a", 1],
        ["m/b/c", 3],
      ],
      result: { missing: ["b/c"], extra: [] },
    },
    { files: [["m/a", 1]], result: { missing: ["b/c"], extra: [] } },
    {
      files: [
        ["m/a", 1],
        ["m/b/c", 2],
        ["m/d", 1],
      ],
      result: { missing: [], extra: ["d"] },
    },
    {
      files: [
        ["m/a", 1],
        ["m/e", 2],
      ],
      result: { missing: ["b/c"], extra: ["e"] },
    },
  ] as const)("$files -> $result", ({ files, result }) => {
    const dir = readPickedDirectory(files.map(([p, s]) => pickedFile(p, s)));
    const match = matchSessionFiles(session, dir!);

    if ("order" in result) {
      expect("files" in match && match.files.map((f) => f.name)).toEqual(
        result.order,
      );
    } else {
      expect(match).toEqual(result);
    }
  });
});

const err = (status: number, reason?: string) =>
  new UploadRequestError(status, "msg", { reason });

describe("classifyFailure", () => {
  it.each([
    { e: err(0), kind: "retry" },
    { e: err(502), kind: "retry" },
    { e: err(500, "ERR_LOCK_TIMEOUT"), kind: "retry" },
    { e: err(503, "unavailable"), kind: "retry" },
    { e: err(503, "ERR_SERVER_SHUTDOWN"), kind: "retry" },
    { e: err(404, "ERR_UPLOAD_NOT_FOUND"), kind: "retry" },
    { e: err(500, "storage_permission_denied"), kind: "fatal" },
    { e: err(409, "ERR_UPLOAD_EXISTS"), kind: "resync" },
    { e: err(409, "ERR_MISMATCHED_OFFSET"), kind: "resync" },
    { e: err(409, "upload_busy"), kind: "busy" },
    { e: err(409, "upload_completed"), kind: "completed" },
    { e: err(503, "too_many_uploads"), kind: "wait" },
    { e: err(404, "not_found"), kind: "gone" },
    { e: err(400, "ERR_SIZE_MISMATCH"), kind: "fatal" },
    { e: err(413), kind: "fatal" },
    { e: new Error("boom"), kind: "fatal" },
  ])("$e.status $e.reason -> $kind", ({ e, kind }) => {
    expect(classifyFailure(e)).toBe(kind);
  });
});

describe("uploadFailure", () => {
  it.each([
    { e: err(409, "already_exists"), kind: "already_exists" },
    {
      e: err(500, "storage_permission_denied"),
      kind: "storage_permission_denied",
    },
    { e: err(404, "not_found"), kind: "gone" },
    { e: err(404), kind: "gone" },
    { e: err(413), kind: "too_large" },
    { e: err(403), kind: "forbidden" },
    { e: err(0), kind: "network" },
    { e: err(400, "ERR_SIZE_MISMATCH"), kind: "other" },
  ])("$e.status $e.reason -> $kind", ({ e, kind }) => {
    expect(uploadFailure(e).kind).toBe(kind);
  });

  it.each([
    {
      kind: "complete_interrupted",
      stage: "complete",
      again: true,
      overwrite: false,
    },
    { kind: "check_failed", stage: "complete", again: false, overwrite: false },
    {
      kind: "already_exists",
      stage: "complete",
      again: false,
      overwrite: true,
    },
    { kind: "network", stage: "upload", again: false, overwrite: false },
  ] as const)(
    "$kind at $stage offers complete again: $again",
    ({ kind, stage, again, overwrite }) => {
      const view = uploadFailureView(kind, stage);
      expect([view.offersCompleteAgain, view.offersOverwrite]).toEqual([
        again,
        overwrite,
      ]);
    },
  );
});

describe("parseUploadError", () => {
  it.each([
    {
      text: '{"message":"exists","reason":"already_exists"}',
      reason: "already_exists",
      message: "exists",
    },
    {
      text: "ERR_LOCK_TIMEOUT: failed to acquire lock before timeout\n",
      reason: "ERR_LOCK_TIMEOUT",
      message: "failed to acquire lock before timeout",
    },
    {
      text: '{"error":"insufficient permissions","required":"model:push"}',
      reason: undefined,
      message: "insufficient permissions (model:push)",
    },
    { text: "", reason: undefined, message: "Bad Gateway" },
  ])("$text", ({ text, reason, message }) => {
    const e = parseUploadError(502, "Bad Gateway", text);
    expect([e.reason, e.message]).toEqual([reason, message]);
  });

  it.each([
    { header: "5", seconds: 5 },
    { header: " 12 ", seconds: 12 },
    { header: "Wed, 21 Oct 2026 07:28:00 GMT", seconds: undefined },
    { header: null, seconds: undefined },
  ])("reads Retry-After $header", ({ header, seconds }) => {
    const e = parseUploadError(
      503,
      "Service Unavailable",
      '{"message":"busy","reason":"too_many_uploads"}',
      header,
    );
    expect(e.retryAfterS).toBe(seconds);
  });
});

it("encodes the tus path metadata as UTF-8 base64", () => {
  expect(tusMetadata("模型/a.json")).toBe(
    `path ${Buffer.from("模型/a.json").toString("base64")}`,
  );
});

describe("progress figures", () => {
  it("measures speed over at least a second", () => {
    expect(
      uploadSpeed([
        [0, 0],
        [500, 100],
      ]),
    ).toBeNull();
    expect(
      uploadSpeed([
        [0, 0],
        [2000, 400],
      ]),
    ).toBe(200);
  });

  it.each([
    { remaining: 0, speed: null, left: 0 },
    { remaining: 100, speed: null, left: null },
    { remaining: 100, speed: 30, left: 4 },
  ])("$remaining at $speed -> $left", ({ remaining, speed, left }) => {
    expect(secondsLeft(remaining, speed)).toBe(left);
  });

  it("does not show 100% before the end", () => {
    expect([percent(999, 1000), percent(1000, 1000), percent(0, 0)]).toEqual([
      99, 100, 100,
    ]);
  });

  it("lists files in flight first and counts the rest", () => {
    const files = [
      { state: "done" },
      { state: "waiting" },
      { state: "uploading" },
      { state: "waiting" },
    ];
    const { shown, hidden } = visibleFiles(files, 2);
    expect([shown.map((f) => f.state), hidden]).toEqual([
      ["uploading", "waiting"],
      1,
    ]);
  });
});

describe("planFile", () => {
  it.each([
    { created: false, complete: false, plan: "create" },
    { created: true, complete: false, plan: "resume" },
    { created: true, complete: true, plan: "done" },
  ])(
    "created $created, complete $complete -> $plan",
    ({ created, complete, plan }) => {
      expect(
        planFile({
          index: 0,
          path: "a",
          size: 1,
          offset: 0,
          created,
          complete,
        }),
      ).toBe(plan);
    },
  );
});

describe("sessionFailure", () => {
  it.each([
    { reason: "check_failed", kind: "check_failed" },
    { reason: "something_new", kind: "complete_failed" },
    { reason: undefined, kind: "complete_failed" },
  ])("reason $reason -> $kind", ({ reason, kind }) => {
    const error = reason
      ? {
          reason,
          message: "m",
          problems: [
            { code: "x", severity: "error" as const, message: "" },
            { code: "y", severity: "warning" as const, message: "" },
          ],
        }
      : undefined;

    const failure = sessionFailure(
      makeUploadSession({ phase: "failed", error }),
    );

    expect(failure.kind).toBe(kind);
    expect(failure.problems.map((p) => p.code)).toEqual(reason ? ["x"] : []);
  });
});

describe("formatDuration", () => {
  const t = (key: string, o?: Record<string, unknown>) =>
    `${o?.count}${key.split(".").pop()}`;

  it.each([
    { seconds: 5, text: "5seconds" },
    { seconds: 200, text: "3minutes 20seconds" },
    { seconds: 3725, text: "1hours 2minutes" },
  ])("$seconds s -> $text", ({ seconds, text }) => {
    expect(formatDuration(seconds, t)).toBe(text);
  });
});

describe("completionStepKey", () => {
  it.each([
    { step: "hashing", key: "model_registries.upload.steps.hashing" },
    { step: undefined, key: "model_registries.upload.steps.starting" },
    { step: "unknown", key: "model_registries.upload.steps.starting" },
  ])("$step -> $key", ({ step, key }) => {
    expect(completionStepKey(step)).toBe(key);
  });
});

describe("manifestOf", () => {
  it("lists each picked file's path and size", () => {
    const dir = readPickedDirectory([
      pickedFile("Qwen/b", 2),
      pickedFile("Qwen/a", 1),
    ]);

    expect(dir && manifestOf(dir)).toEqual([
      { path: "a", size: 1 },
      { path: "b", size: 2 },
    ]);
  });
});

describe("uploadControls", () => {
  const failed = (kind: string, stage: "upload" | "complete" | "cancel") => ({
    stage,
    failure: {
      kind: kind as "network",
      detail: "",
      problems: [],
      references: [],
    },
  });

  it.each([
    { name: "uploading", state: {}, offered: ["pause", "cancel"] },
    {
      name: "paused",
      state: { phase: "paused" },
      offered: ["resume", "cancel"],
    },
    {
      name: "paused after a refused cancel",
      state: { phase: "paused", failure: failed("network", "cancel") },
      offered: ["resume", "retry", "cancel"],
    },
    { name: "completing", state: { phase: "completing" }, offered: [] },
    {
      name: "upload failed",
      state: { phase: "failed", failure: failed("network", "upload") },
      offered: ["retry", "cancel"],
    },
    {
      name: "complete interrupted",
      state: {
        phase: "failed",
        failure: failed("complete_interrupted", "complete"),
      },
      offered: ["completeAgain", "cancel"],
    },
    {
      name: "version exists on complete",
      state: { phase: "failed", failure: failed("already_exists", "complete") },
      offered: ["overwrite", "cancel"],
    },
    {
      name: "gone",
      state: { phase: "failed", failure: failed("gone", "upload") },
      offered: [],
    },
    { name: "completed", state: { phase: "completed" }, offered: [] },
  ] as const)("$name offers $offered", ({ state, offered }) => {
    const controls = uploadControls(makeTaskState(state));
    const shown = Object.entries(controls)
      .filter(([, v]) => v === "offered")
      .map(([k]) => k);

    expect(shown).toEqual(offered);
  });

  it.each([
    { phase: "uploading", cancel: "offered", dismiss: false },
    { phase: "completing", cancel: "disabled", dismiss: false },
    { phase: "cancelling", cancel: "disabled", dismiss: false },
    { phase: "cancelled", cancel: "hidden", dismiss: true },
  ] as const)(
    "$phase: cancel $cancel, dismiss $dismiss",
    ({ phase, cancel, dismiss }) => {
      expect(uploadControls(makeTaskState({ phase }))).toMatchObject({
        cancel,
        dismiss,
      });
    },
  );
});

describe("task summaries", () => {
  it("counts the bytes a session holds", () => {
    const session = makeUploadSession({
      files: [
        {
          index: 0,
          path: "a",
          size: 4,
          created: true,
          offset: 4,
          complete: true,
        },
        {
          index: 1,
          path: "b",
          size: 6,
          created: true,
          offset: 2,
          complete: false,
        },
      ],
    });

    expect(sessionProgress(session)).toEqual({ sent: 6, total: 10 });
  });

  it("sums only the transferring tasks for the header button", () => {
    expect(
      uploadingSummary([
        makeTaskState({ sentBytes: 10, totalBytes: 100 }),
        makeTaskState({ sentBytes: 40, totalBytes: 100 }),
        makeTaskState({ phase: "paused", sentBytes: 0, totalBytes: 800 }),
      ]),
    ).toEqual({ count: 2, percent: 25 });
  });

  it.each([
    { selected: null, shown: "b" },
    { selected: "a", shown: "a" },
    { selected: "gone", shown: undefined },
    { selected: "new", shown: undefined },
  ])("dialog with $selected picked shows $shown", ({ selected, shown }) => {
    expect(shownTask(["a", "b"], selected)).toBe(shown);
  });

  it("links to the registry page with an optional query", () => {
    const target = { workspace: "a b", registry: "nfs" };

    expect(registryHref(target)).toBe("/a%20b/model-registries/show/nfs");
    expect(registryHref(target, { upload: "s1" })).toBe(
      "/a%20b/model-registries/show/nfs?upload=s1",
    );
  });
});
