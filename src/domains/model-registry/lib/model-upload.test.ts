// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  classifyFailure,
  matchSessionFiles,
  percent,
  pickedDirectoryError,
  readPickedDirectory,
  secondsLeft,
  uploadEntryPoint,
  uploadFailure,
  uploadFailureView,
  uploadSpeed,
  visibleFiles,
} from "@/domains/model-registry/lib/model-upload";
import {
  parseUploadError,
  tusMetadata,
  UploadRequestError,
} from "@/domains/model-registry/lib/model-uploads";
import { makeNfsRegistry } from "@/domains/model-registry/testing/builders";

/** A file as a `webkitdirectory` picker hands it over. */
const picked = (relative: string, size: number) => {
  const file = new File(
    [new Uint8Array(size)],
    relative.split("/").pop() ?? "",
  );
  Object.defineProperty(file, "webkitRelativePath", { value: relative });
  return file;
};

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
      picked("qwen/model.safetensors", 10),
      picked("qwen/.cache/huggingface/x.lock", 1),
      picked("qwen/config.json", 2),
      picked("qwen/.neutree/checksums", 1),
      picked("qwen/sub/.cache/kept", 3),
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
    const dir = readPickedDirectory([picked("m/.cache/a", 1)]);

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
      result: { mismatched: ["b/c"] },
    },
    { files: [["m/a", 1]], result: { mismatched: ["b/c"] } },
    {
      files: [
        ["m/a", 1],
        ["m/b/c", 2],
        ["m/d", 1],
      ],
      result: { mismatched: ["d"] },
    },
  ] as const)("$files -> $result", ({ files, result }) => {
    const dir = readPickedDirectory(files.map(([p, s]) => picked(p, s)));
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
