import type { RegistryProblem } from "@/foundation/model-reference/registry-models";

const KNOWN_PROBLEMS = new Set([
  "empty",
  "symlink",
  "hf_cache_layout",
  "config_invalid",
  "index_invalid",
  "shard_missing",
  "shard_truncated",
  "shard_invalid",
  "gguf_split_missing",
  "model_yaml_invalid",
  "unreadable",
  "temp_files",
  "no_known_weights",
  "config_missing",
  "tokenizer_missing",
]);

/** A problem in the user's language where the code is known, else the
 * server's message. */
export function registryProblemText(
  problem: RegistryProblem,
  t: (key: string) => string,
): string {
  return KNOWN_PROBLEMS.has(problem.code)
    ? t(`model_registries.problems.${problem.code}`)
    : problem.message;
}

/** The file a problem points at, or null when the server named none. */
export function registryProblemPath(problem: RegistryProblem): string | null {
  return problem.path?.trim() || null;
}

// Mirrors the path-only warnings of the server's structure check
// (internal/model_registry/bentoml/check.go); keep the two in sync.
const RSYNC_TEMP_NAME = /^\..+\.[A-Za-z0-9]{6}$/;
const PYTORCH_BIN_NAME = /^pytorch_model.*\.bin$/;
const TOKENIZER_FILES = [
  "tokenizer.json",
  "tokenizer.model",
  "tokenizer_config.json",
];

const warning = (
  code: string,
  message: string,
  path?: string,
): RegistryProblem => ({ severity: "warning", code, message, path });

/**
 * The structure warnings the server would report for these files, judged from
 * their paths (relative to the model directory) alone.
 */
export function pathStructureWarnings(paths: string[]): RegistryProblem[] {
  if (!paths.length) return [];

  const names = paths.map((p) => p.slice(p.lastIndexOf("/") + 1));
  const topLevel = new Set(paths.filter((p) => !p.includes("/")));
  const problems: RegistryProblem[] = [];

  const temp = paths.filter((_, i) => {
    const name = names[i];
    return name.endsWith(".part") || RSYNC_TEMP_NAME.test(name);
  });
  if (temp.length) {
    problems.push(
      warning(
        "temp_files",
        `${temp.length} partial or temporary file(s) found, e.g. ${temp[0]}; they will be published too; make sure the copy has finished`,
        temp[0],
      ),
    );
  }

  const hasSafetensors =
    names.some((n) => n.endsWith(".safetensors")) ||
    topLevel.has("model.safetensors.index.json");
  const hasGGUF = names.some((n) => n.endsWith(".gguf"));
  const hasStrata = names.some((n) => n.endsWith(".strata"));
  const hasBin = names.some((n) => PYTORCH_BIN_NAME.test(n));

  if (!hasSafetensors && !hasGGUF && !hasStrata && !hasBin) {
    problems.push(
      warning(
        "no_known_weights",
        "no .safetensors, .gguf, .strata or pytorch_model*.bin weights found",
      ),
    );
  }

  if (hasSafetensors || hasBin) {
    if (!topLevel.has("config.json")) {
      problems.push(warning("config_missing", "config.json is missing"));
    }
    if (!TOKENIZER_FILES.some((f) => topLevel.has(f))) {
      problems.push(
        warning(
          "tokenizer_missing",
          `no tokenizer file (${TOKENIZER_FILES.join(", ")}) found`,
        ),
      );
    }
  }

  return problems;
}
