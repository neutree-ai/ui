import { describe, expect, it } from "vitest";
import {
  pathStructureWarnings,
  registryProblemPath,
  registryProblemText,
} from "@/domains/model-registry/lib/registry-problems";
import type { RegistryProblem } from "@/foundation/model-reference/registry-models";

const problem = (code: string): RegistryProblem => ({
  code,
  severity: "error",
  message: `${code} message`,
});

const t = (key: string) => key;

describe("registryProblemPath", () => {
  it.each([
    { path: "sub/a.bin", want: "sub/a.bin" },
    { path: " a.gguf ", want: "a.gguf" },
    { path: undefined, want: null },
    { path: "", want: null },
    { path: "  ", want: null },
  ])("'$path' -> $want", ({ path, want }) => {
    expect(registryProblemPath({ ...problem("empty"), path })).toBe(want);
  });
});

describe("registryProblemText", () => {
  it("names known codes and leaves unknown ones to the server message", () => {
    expect(registryProblemText(problem("shard_missing"), t)).toBe(
      "model_registries.problems.shard_missing",
    );
    expect(
      registryProblemText({ ...problem("something_new"), message: "new" }, t),
    ).toBe("new");
  });
});

const codes = (paths: string[]) =>
  pathStructureWarnings(paths).map((p) => p.code);

describe("pathStructureWarnings", () => {
  it.each([
    {
      label: "complete safetensors model",
      paths: ["config.json", "tokenizer.json", "model.safetensors"],
      want: [],
    },
    {
      label: "sharded via the index only",
      paths: ["model.safetensors.index.json"],
      want: ["config_missing", "tokenizer_missing"],
    },
    {
      label: "weights in a subdirectory",
      paths: ["sub/config.json", "sub/tokenizer.json", "sub/model.safetensors"],
      want: ["config_missing", "tokenizer_missing"],
    },
    {
      label: "bin weights, tokenizer.model",
      paths: ["config.json", "tokenizer.model", "pytorch_model-00001.bin"],
      want: [],
    },
    {
      label: "other .bin files are not weights",
      paths: ["config.json", "tokenizer.json", "optimizer.bin"],
      want: ["no_known_weights"],
    },
    {
      label: "gguf needs no config or tokenizer",
      paths: ["model-q4.gguf"],
      want: [],
    },
    {
      label: "strata needs no config or tokenizer",
      paths: ["model-SQ-10.strata"],
      want: [],
    },
    {
      label: "no weights at all",
      paths: ["README.md"],
      want: ["no_known_weights"],
    },
    { label: "empty", paths: [], want: [] },
  ])("$label -> $want", ({ paths, want }) => {
    expect(codes(paths)).toEqual(want);
  });

  it.each(["sub/model.safetensors.part", ".model.safetensors.Ab12Z9"])(
    "flags the temporary file %s",
    (temp) => {
      const [first] = pathStructureWarnings([
        "config.json",
        "tokenizer.json",
        "model.safetensors",
        temp,
      ]);

      expect(first).toMatchObject({ code: "temp_files", path: temp });
    },
  );

  it("does not take an ordinary dotfile for an rsync temp", () => {
    expect(codes(["a.gguf", ".gitattributes"])).toEqual([]);
  });
});
