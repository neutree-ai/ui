// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  defaultImportName,
  FAILURE_KINDS,
  importNameError,
  importRequest,
  importTag,
  importVersionError,
  inboxEntryPoint,
  inboxFailure,
  inboxFailureView,
  inboxFormatLabel,
  inboxPath,
  inboxProblemPath,
  inboxProblemText,
  inboxRowView,
} from "@/domains/model-registry/lib/model-registry-inbox";
import {
  makeInboxEntry as entry,
  makeNfsRegistry as registry,
} from "@/domains/model-registry/testing/builders";
import {
  RegistryModelError,
  type RegistryModelErrorReason,
  type RegistryProblem,
} from "@/foundation/model-reference/registry-models";

const problem = (
  code: string,
  severity: RegistryProblem["severity"] = "error",
): RegistryProblem => ({ code, severity, message: `${code} message` });

const t = (key: string) => key;

describe("inboxEntryPoint", () => {
  it.each([
    {
      label: "nfs bentoml with push",
      reg: registry(),
      push: true,
      kind: "available",
    },
    { label: "no push", reg: registry(), push: false, kind: "hidden" },
    {
      label: "push still checking",
      reg: registry(),
      push: undefined,
      kind: "hidden",
    },
    {
      label: "file:// bentoml",
      reg: registry({ url: "file:///data" }),
      push: true,
      kind: "hidden",
    },
    {
      label: "hugging face",
      reg: registry({ type: "hugging-face", url: "https://huggingface.co" }),
      push: true,
      kind: "hidden",
    },
    {
      label: "upper-case scheme",
      reg: registry({ url: "NFS://h:/p" }),
      push: true,
      kind: "available",
    },
    {
      label: "registry failed",
      reg: registry({ phase: "Failed" }),
      push: true,
      kind: "registryUnavailable",
    },
    {
      label: "registry being deleted",
      reg: registry({ deleted: true }),
      push: true,
      kind: "registryUnavailable",
    },
    {
      label: "registry deleted",
      reg: registry({ phase: "Deleted" }),
      push: true,
      kind: "registryUnavailable",
    },
    {
      label: "inbox ready",
      reg: registry({ inbox: { ready: true } }),
      push: true,
      kind: "available",
    },
  ])("$label -> $kind", ({ reg, push, kind }) => {
    expect(inboxEntryPoint(reg, push).kind).toBe(kind);
  });

  it("carries the reason the inbox could not be prepared", () => {
    expect(
      inboxEntryPoint(
        registry({ inbox: { ready: false, message: "permission denied" } }),
        true,
      ),
    ).toEqual({ kind: "inboxUnavailable", message: "permission denied" });
    expect(
      inboxEntryPoint(registry({ inbox: { ready: false, message: "" } }), true),
    ).toEqual({ kind: "inboxUnavailable", message: undefined });
  });
});

describe("inboxPath", () => {
  it.each([
    { url: "nfs://h:/srv/models/", path: "nfs://h:/srv/models/inbox/" },
    { url: "nfs://h:/srv/models", path: "nfs://h:/srv/models/inbox/" },
    { url: "nfs://h:/srv/models//", path: "nfs://h:/srv/models/inbox/" },
    { url: "  nfs://h:/srv/models/ ", path: "nfs://h:/srv/models/inbox/" },
  ])("'$url' -> $path", ({ url, path }) => {
    expect(inboxPath(url)).toBe(path);
  });
});

describe("inboxRowView", () => {
  it("blocks on an error and lists warnings apart from temp files", () => {
    const view = inboxRowView(
      entry({
        problems: [
          problem("config_invalid"),
          problem("tokenizer_missing", "warning"),
          problem("temp_files", "warning"),
        ],
      }),
    );
    expect(view.canImport).toBe(false);
    expect(view.errors.map((p) => p.code)).toEqual(["config_invalid"]);
    expect(view.warnings.map((p) => p.code)).toEqual(["tokenizer_missing"]);
    expect(view.tempFiles?.code).toBe("temp_files");
  });

  it.each([
    { label: "no problems", problems: [], canImport: true, clean: true },
    {
      label: "a warning",
      problems: [problem("tokenizer_missing", "warning")],
      canImport: true,
      clean: false,
    },
    {
      label: "temp files",
      problems: [problem("temp_files", "warning")],
      canImport: true,
      clean: false,
    },
    {
      label: "an error",
      problems: [problem("empty")],
      canImport: false,
      clean: false,
    },
  ])(
    "$label -> import $canImport, clean $clean",
    ({ problems, canImport, clean }) => {
      expect(inboxRowView(entry({ problems }))).toMatchObject({
        canImport,
        clean,
      });
    },
  );

  it("treats a check timeout as unchecked, not as a model problem", () => {
    const view = inboxRowView(
      entry({ ready: false, problems: [problem("check_timeout")] }),
    );
    expect(view).toMatchObject({
      checked: false,
      errors: [],
      canImport: false,
      clean: false,
    });
  });

  it("blocks a directory the server cannot move", () => {
    expect(inboxRowView(entry({ claimable: false }))).toMatchObject({
      unclaimable: true,
      canImport: false,
      clean: false,
    });
  });
});

describe("inboxProblemPath", () => {
  it.each([
    { path: "sub/a.bin", want: "sub/a.bin" },
    { path: " a.gguf ", want: "a.gguf" },
    { path: undefined, want: null },
    { path: "", want: null },
    { path: "  ", want: null },
  ])("'$path' -> $want", ({ path, want }) => {
    expect(inboxProblemPath({ ...problem("empty"), path })).toBe(want);
  });
});

describe("inboxFormatLabel", () => {
  it("names known formats and shows others as sent", () => {
    expect(inboxFormatLabel("gguf", t)).toBe(
      "model_registries.inbox.formats.gguf",
    );
    expect(inboxFormatLabel("onnx", t)).toBe("onnx");
  });
});

describe("defaultImportName / importTag", () => {
  it("starts from the lowercased directory name", () => {
    expect(defaultImportName(entry({ name: "Qwen3-8B" }))).toBe("qwen3-8b");
  });

  it.each([
    { name: "Qwen", version: "V1", tag: "qwen:v1" },
    { name: "qwen", version: "", tag: "qwen:auto" },
  ])("$name + '$version' -> $tag", ({ name, version, tag }) => {
    expect(importTag(name, version, "auto")).toBe(tag);
  });
});

describe("inboxProblemText", () => {
  it("names known codes and leaves unknown ones to the server message", () => {
    expect(inboxProblemText(problem("shard_missing"), t)).toBe(
      "model_registries.inbox.problems.shard_missing",
    );
    expect(
      inboxProblemText({ ...problem("something_new"), message: "new" }, t),
    ).toBe("new");
  });
});

describe("importNameError", () => {
  it.each([
    { name: "qwen3-8b", error: null },
    { name: "Qwen3_8B", error: null }, // the server lowercases first
    { name: "a", error: null },
    { name: "", error: "nameRequired" },
    { name: " qwen", error: "whitespace" },
    { name: "-qwen", error: "nameInvalid" },
    { name: "qwen.", error: "nameInvalid" },
    { name: "qwen 3", error: "nameInvalid" },
    { name: "qwen/3", error: "nameInvalid" },
    { name: "a".repeat(63), error: null },
    { name: "a".repeat(64), error: "nameTooLong" },
  ])("'$name' -> $error", ({ name, error }) => {
    expect(importNameError(name)).toBe(
      error && `model_registries.inbox.validation.${error}`,
    );
  });
});

describe("importVersionError", () => {
  it.each([
    { version: "", error: null },
    { version: "v1.0", error: null },
    { version: "LATEST", error: "versionLatest" },
    { version: " v1", error: "whitespace" },
    { version: "a/b", error: "versionPath" },
    { version: "a\\b", error: "versionPath" },
    { version: "..", error: "versionPath" },
    { version: "v..1", error: "versionPath" },
    { version: ".", error: "versionPath" },
    { version: "v:1", error: "versionColon" },
  ])("'$version' -> $error", ({ version, error }) => {
    expect(importVersionError(version)).toBe(
      error && `model_registries.inbox.validation.${error}`,
    );
  });
});

describe("importRequest", () => {
  it("omits an empty version and sends force only when asked", () => {
    expect(importRequest("qwen", "")).toEqual({ name: "qwen" });
    expect(importRequest("qwen", "v1", true)).toEqual({
      name: "qwen",
      version: "v1",
      force: true,
    });
    expect(importRequest("qwen", "latest")).toBeNull();
    expect(importRequest("qwen 3", "")).toBeNull();
  });
});

describe("inboxFailure", () => {
  it.each(
    Object.entries(FAILURE_KINDS) as [RegistryModelErrorReason, string][],
  )("reads reason %s as %s", (reason, kind) => {
    const error = new RegistryModelError(409, { reason, message: "m" });
    expect(inboxFailure(error).kind).toBe(kind);
  });

  it("keeps the blocking problems of a failed check and the references of a conflict", () => {
    const failed = inboxFailure(
      new RegistryModelError(422, {
        reason: "check_failed",
        message: "m",
        problems: [
          problem("shard_truncated"),
          problem("tokenizer_missing", "warning"),
        ],
      }),
    );
    expect(failed.problems.map((p) => p.code)).toEqual(["shard_truncated"]);

    const inUse = inboxFailure(
      new RegistryModelError(409, {
        reason: "in_use",
        references: [{ kind: "Endpoint", name: "e", workspace: "default" }],
      }),
    );
    expect(inUse.references).toHaveLength(1);
  });

  it("falls back to other for an unnamed refusal", () => {
    expect(
      inboxFailure(new RegistryModelError(500, { message: "x" })),
    ).toMatchObject({ kind: "other", detail: "x" });
    expect(inboxFailure(new Error("network"))).toMatchObject({
      kind: "other",
      detail: "network",
    });
    expect(
      inboxFailure(
        new RegistryModelError(400, { reason: "brand_new" as never }),
      ).kind,
    ).toBe("other");
    expect(inboxFailure("boom")).toMatchObject({ kind: "other" });
  });
});

describe("inboxFailureView", () => {
  it.each([
    {
      kind: "already_exists",
      tone: "warning",
      offersOverwrite: true,
      showsExportHint: false,
    },
    {
      kind: "storage_permission_denied",
      tone: "destructive",
      offersOverwrite: false,
      showsExportHint: true,
    },
    {
      kind: "in_use",
      tone: "destructive",
      offersOverwrite: false,
      showsExportHint: false,
    },
    {
      kind: "other",
      tone: "destructive",
      offersOverwrite: false,
      showsExportHint: false,
    },
  ] as const)("$kind", ({ kind, ...view }) => {
    expect(inboxFailureView(kind)).toEqual(view);
  });
});
