// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { InboxEntry } from "@/domains/model-registry/lib/model-registries";
import {
  importNameError,
  importRequest,
  importVersionError,
  inboxEntryPoint,
  inboxFailure,
  inboxPaths,
  inboxProblemLabelKey,
  inboxProblemPath,
  inboxRowView,
} from "@/domains/model-registry/lib/model-registry-inbox";
import type { ModelRegistry } from "@/domains/model-registry/types";
import {
  RegistryModelError,
  type RegistryProblem,
} from "@/foundation/model-reference/registry-models";

const registry = ({
  type = "bentoml",
  url = "nfs://10.0.0.1:/srv/models",
  phase = "Connected",
  inbox,
}: {
  type?: string;
  url?: string;
  phase?: string;
  inbox?: { ready: boolean; message?: string };
} = {}) =>
  ({
    metadata: { name: "r", workspace: "default" },
    spec: { type, url },
    status: { phase, inbox },
  }) as unknown as ModelRegistry;

const problem = (
  code: string,
  severity: RegistryProblem["severity"] = "error",
): RegistryProblem => ({ code, severity, message: `${code} message` });

const entry = (overrides: Partial<InboxEntry> = {}): InboxEntry => ({
  name: "qwen3",
  size_bytes: 1,
  file_count: 1,
  format: "safetensors",
  ready: true,
  claimable: true,
  problems: [],
  ...overrides,
});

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
  });
});

describe("inboxPaths", () => {
  it("places inbox/ and .incoming/ under the export root", () => {
    expect(inboxPaths("nfs://h:/srv/models/")).toEqual({
      inbox: "nfs://h:/srv/models/inbox/",
      incoming: "nfs://h:/srv/models/inbox/.incoming/",
    });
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

  it("allows warnings only", () => {
    const view = inboxRowView(
      entry({ problems: [problem("temp_files", "warning")] }),
    );
    expect(view.canImport).toBe(true);
  });

  it("treats a check timeout as unchecked, not as a model problem", () => {
    const view = inboxRowView(
      entry({ ready: false, problems: [problem("check_timeout")] }),
    );
    expect(view).toMatchObject({
      checked: false,
      errors: [],
      canImport: false,
    });
  });

  it("blocks a directory the server cannot move", () => {
    expect(inboxRowView(entry({ claimable: false })).canImport).toBe(false);
  });
});

describe("inboxProblemLabelKey", () => {
  it("names known codes and leaves unknown ones to the server message", () => {
    expect(inboxProblemLabelKey("shard_missing")).toBe(
      "model_registries.inbox.problems.shard_missing",
    );
    expect(inboxProblemLabelKey("something_new")).toBeNull();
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
  });
});

describe("inboxFailure", () => {
  it.each([
    "already_exists",
    "in_use",
    "import_in_progress",
    "storage_permission_denied",
    "unavailable",
    "not_found",
  ])("reads reason %s", (reason) => {
    const error = new RegistryModelError(409, {
      reason: reason as never,
      message: "m",
    });
    expect(inboxFailure(error).kind).toBe(reason);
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
    expect(inboxFailure(new Error("network")).kind).toBe("other");
  });
});

describe("inboxProblemPath", () => {
  const withPath = (code: string, path: string) => ({
    ...problem(code),
    path,
  });

  it.each([
    {
      label: "label names the path",
      code: "index_invalid",
      path: "model.safetensors.index.json",
      text: "model.safetensors.index.json cannot be parsed",
      shown: null,
    },
    {
      label: "message names the base name",
      code: "unknown_code",
      path: "sub/a.bin",
      text: "a.bin is odd",
      shown: null,
    },
    {
      label: "inherent config.json",
      code: "config_invalid",
      path: "config.json",
      text: "config.json cannot be parsed",
      shown: null,
    },
    {
      label: "inherent config.json, localized label",
      code: "config_missing",
      path: "config.json",
      text: "缺少配置",
      shown: null,
    },
    {
      label: "inherent model.yaml",
      code: "model_yaml_invalid",
      path: "model.yaml",
      text: "无法解析",
      shown: null,
    },
    {
      label: "inherent snapshots",
      code: "hf_cache_layout",
      path: "snapshots",
      text: "cache layout",
      shown: null,
    },
    {
      label: "missing shard name",
      code: "shard_missing",
      path: "model-00003-of-00005.safetensors",
      text: "A shard named in the index is missing",
      shown: "model-00003-of-00005.safetensors",
    },
    {
      label: "symlink path",
      code: "symlink",
      path: "alias.gguf",
      text: "Contains symlinks",
      shown: "alias.gguf",
    },
    { label: "no path", code: "empty", path: "", text: "empty", shown: null },
  ])("$label", ({ code, path, text, shown }) => {
    expect(inboxProblemPath(withPath(code, path), text)).toBe(shown);
  });
});
