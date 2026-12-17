#!/usr/bin/env node
/**
 * Keeps a missing value from turning back into presentation syntax.
 *
 * Formatters return a real value or null. The component that finally renders
 * the value chooses <EmptyValue />, which owns both the character and its
 * colour. Literal placeholders are rejected here because they bypass both.
 *
 * Usage: node tools/check-empty-values.cjs
 */

const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const SRC_DIR = "src";

/**
 * These are punctuation or parser delimiters, not placeholders. Keep the
 * complete source line in the entry: moving or changing one makes the audit ask
 * for a fresh review instead of silently carrying the exception forward.
 */
const ALLOWED_LITERAL_LINES = [
  {
    file: "src/domains/api-key/components/ApiKeyRankingOverview.tsx",
    source: "- {entry.description}",
    reason: "text separator before a description",
  },
  {
    file: "src/domains/cluster/components/ModelCacheFields.tsx",
    source: '#{index + 1} -{" "}',
    reason: "text separator between an index and a type",
  },
  {
    file: "src/domains/endpoint/lib/engine-cache-args.ts",
    source: 'const dashed = name.replaceAll("_", "-");',
    count: 2,
    reason: "hyphen is part of a derived cache argument name",
  },
  {
    file: "src/foundation/providers/data-provider/utils/clean-internal-fields.ts",
    source: 'if (key.startsWith("-")) {',
    reason: "hyphen identifies an internal field",
  },
  {
    file: "src/pages/ai-traces/components/TraceStatsChart.tsx",
    source: 'const parts = date.split("-");',
    reason: "hyphen is the ISO date delimiter",
  },
  {
    file: "src/pages/model-usage/components/UsageChart.tsx",
    source: "- {description}",
    reason: "text separator before a description",
  },
  {
    file: "src/domains/model-usage/lib/model-usage-display-date.ts",
    source: 'const parts = date.split("-");',
    reason: "hyphen is the ISO date delimiter",
  },
  {
    file: "src/domains/endpoint/components/ModelTask.tsx",
    source: '.split("-")',
    reason: "hyphen is the task identifier delimiter",
  },
];

/**
 * EMPTY_VALUE is not a rendered value. These two non-React uses are the only
 * places that need the underlying character: a native input placeholder paints
 * with its own placeholder token, and a chart series needs a stable string key.
 */
const ALLOWED_EMPTY_VALUE_LINES = [
  {
    file: "src/domains/user/hooks/use-user-form.tsx",
    source: "placeholder: EMPTY_VALUE",
    reason: "native input placeholders use the shared placeholder colour",
  },
  {
    file: "src/pages/model-usage/lib/usage-series.ts",
    source: "r.model_name ?? EMPTY_VALUE",
    reason: "stable aggregation key for rows without a model",
  },
];

const HINT = [
  "Format missing data as null and render <EmptyValue /> where the value reaches the UI.",
  "If the character is punctuation or belongs to a parser/identifier, add an explicit",
  "complete-line exception with a reason to tools/check-empty-values.cjs.",
].join("\n");

function collectSourceFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.(test|spec)\.(ts|tsx)$/.test(entry.name) &&
      full !== "src/foundation/type/EmptyValue.tsx"
    ) {
      files.push(full);
    }
  }
  return files;
}

function sourceLine(sourceFile, node) {
  const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart());
  return sourceFile.text.split(/\r?\n/)[line].trim();
}

function isDashLiteral(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text === "-" || node.text === "—";
  }
  if (ts.isJsxText(node)) {
    return node.text.trim() === "-" || node.text.trim() === "—";
  }
  return false;
}

function auditFile(file) {
  const text = fs.readFileSync(file, "utf8");
  const sourceFile = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found = [];

  const visit = (node) => {
    if (isDashLiteral(node)) {
      found.push({
        file,
        line: sourceLine(sourceFile, node),
        kind: "literal",
      });
    }
    const aliasesEmptyValue =
      ts.isIdentifier(node) &&
      node.text === "EMPTY_VALUE" &&
      ts.isImportSpecifier(node.parent) &&
      node.parent.propertyName === node &&
      node.parent.name.text !== node.text;
    if (
      aliasesEmptyValue ||
      (ts.isIdentifier(node) &&
        node.text === "EMPTY_VALUE" &&
        !ts.isImportSpecifier(node.parent))
    ) {
      found.push({
        file,
        line: sourceLine(sourceFile, node),
        kind: "constant",
      });
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return found;
}

function takeAllowed(found, allowed) {
  const violations = [];
  for (const item of found) {
    const index = allowed.findIndex(
      (entry) =>
        entry.file === item.file &&
        item.line.includes(entry.source) &&
        entry.remaining > 0,
    );
    if (index === -1) {
      violations.push(item);
    } else {
      allowed[index].remaining -= 1;
    }
  }
  return violations;
}

if (!fs.existsSync(SRC_DIR)) {
  console.error(
    `FAIL ${SRC_DIR}/ not found; run this script from the repo root`,
  );
  process.exit(1);
}

const literalAllowances = ALLOWED_LITERAL_LINES.map((entry) => ({
  ...entry,
  remaining: entry.count ?? 1,
}));
const constantAllowances = ALLOWED_EMPTY_VALUE_LINES.map((entry) => ({
  ...entry,
  remaining: 1,
}));

const found = collectSourceFiles(SRC_DIR).flatMap(auditFile);
const violations = [
  ...takeAllowed(
    found.filter((item) => item.kind === "literal"),
    literalAllowances,
  ),
  ...takeAllowed(
    found.filter((item) => item.kind === "constant"),
    constantAllowances,
  ),
];
const unusedAllowances = [...literalAllowances, ...constantAllowances].filter(
  (entry) => entry.remaining > 0,
);

if (violations.length > 0 || unusedAllowances.length > 0) {
  const lines = [];
  if (violations.length > 0) {
    lines.push(
      `FAIL ${violations.length} unclassified empty-value source site(s):`,
      ...violations.map(
        (item) => `  ${item.file}  ${JSON.stringify(item.line)} (${item.kind})`,
      ),
      "",
      HINT,
    );
  }
  if (unusedAllowances.length > 0) {
    lines.push(
      `FAIL ${unusedAllowances.length} empty-value exception(s) no longer match:`,
      ...unusedAllowances.map(
        (entry) => `  ${entry.file}  ${JSON.stringify(entry.source)}`,
      ),
    );
  }
  console.error(lines.join("\n"));
  process.exit(1);
}

console.log("✅ Empty-value characters and colour have one rendering path.");
