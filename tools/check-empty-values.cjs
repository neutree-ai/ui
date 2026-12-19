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
 * A dash that is punctuation or a parser delimiter, or a non-render use of
 * EMPTY_VALUE, is marked on the line above with its reason, as ddu-override
 * marks are: `// empty-value-ok: <reason>`, or the same text in a JSX comment
 * between JSX children. A mark covers the next code line, or its own line when
 * code shares it (as a formatter leaves a JSX comment before text); a mark
 * without a reason, or with nothing to excuse, fails.
 */
const MARK_RE =
  /^\s*(?:\/\/\s*empty-value-ok\b:?(.*)|\{?\/\*\s*empty-value-ok\b:?(.*?)\*\/\}?)\s*$/;
const INLINE_MARK_RE = /\/\*\s*empty-value-ok\b:?(.*?)\*\//;

const HINT = [
  "Format missing data as null and render <EmptyValue /> where the value reaches the UI.",
  "If the character is punctuation or belongs to a parser/identifier, or the constant",
  "fills a non-render slot, mark the line above: `// empty-value-ok: <reason>`",
  "(between JSX children: `{/* empty-value-ok: <reason> */}`).",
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

function lineOf(sourceFile, node) {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart()).line;
}

/** Marks by the code line they cover, plus marks that fail on their own. */
function readMarks(file, lines) {
  const covered = new Map();
  const errors = [];
  lines.forEach((text, index) => {
    const match = MARK_RE.exec(text) ?? INLINE_MARK_RE.exec(text);
    if (!match) return;
    if (!(match[1] ?? match[2] ?? "").trim()) {
      errors.push(`${file}:${index + 1}  empty-value-ok mark has no reason`);
      return;
    }
    if (!MARK_RE.test(text)) {
      covered.set(index, index);
      return;
    }
    let next = index + 1;
    while (
      next < lines.length &&
      (!lines[next].trim() || MARK_RE.test(lines[next]))
    ) {
      next += 1;
    }
    covered.set(next, index);
  });
  return { covered, errors };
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
  const lines = text.split(/\r?\n/);
  const sourceFile = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const { covered, errors } = readMarks(file, lines);
  const usedMarks = new Set();
  const report = (node, kind) => {
    const line = lineOf(sourceFile, node);
    if (covered.has(line)) {
      usedMarks.add(covered.get(line));
      return;
    }
    errors.push(
      `${file}:${line + 1}  ${JSON.stringify(lines[line].trim())} (${kind})`,
    );
  };

  const visit = (node) => {
    if (isDashLiteral(node)) report(node, "literal");
    // A plain import is not a use; an aliased import is, since uses of the
    // alias are not named EMPTY_VALUE.
    if (
      ts.isIdentifier(node) &&
      node.text === "EMPTY_VALUE" &&
      (!ts.isImportSpecifier(node.parent) || node.parent.propertyName === node)
    ) {
      report(node, "constant");
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  for (const index of covered.values()) {
    if (!usedMarks.has(index)) {
      errors.push(
        `${file}:${index + 1}  unused empty-value-ok mark: the line it covers has no empty-value site`,
      );
    }
  }
  return errors;
}

if (!fs.existsSync(SRC_DIR)) {
  console.error(
    `FAIL ${SRC_DIR}/ not found; run this script from the repo root`,
  );
  process.exit(1);
}

const failures = collectSourceFiles(SRC_DIR).flatMap(auditFile);
if (failures.length > 0) {
  console.error(
    [
      `FAIL ${failures.length} unclassified empty-value site(s) or mark error(s):`,
      ...failures.map((line) => `  ${line}`),
      "",
      HINT,
    ].join("\n"),
  );
  process.exit(1);
}

console.log("✅ Empty-value characters and colour have one rendering path.");
