import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import { builtinModules, stripTypeScriptTypes } from "module";

const execFileAsync = promisify(execFile);
const NODE_BUILTINS = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
]);

/**
 * Parses a GitHub unified diff `patch` string and returns the set of valid
 * head-file line numbers present in added or context lines.
 */
export function extractValidPatchLines(patchText) {
  const validLines = new Set();
  if (!patchText || typeof patchText !== "string") return validLines;

  const lines = patchText.split(/\r?\n/);
  let currentNewLine = 0;

  for (const line of lines) {
    const hunkMatch = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunkMatch) {
      currentNewLine = Number.parseInt(hunkMatch[1], 10);
      continue;
    }
    if (currentNewLine <= 0) continue;

    if (line.startsWith("+") || line.startsWith(" ")) {
      validLines.add(currentNewLine);
      currentNewLine += 1;
    } else if (line.startsWith("-")) {
      // Deletion lines don't advance head file line numbers
    }
  }

  return validLines;
}

/**
 * Formats a clean line-numbered diff preview showing removed vs suggested lines.
 */
export function buildDiffPreview(startLine, originalSnippet, suggestedSnippet) {
  const out = [];
  const origLines = String(originalSnippet || "").split(/\r?\n/);
  const suggLines = String(suggestedSnippet || "").split(/\r?\n/);

  origLines.forEach((line, idx) => {
    if (line === "" && origLines.length === 1) return;
    out.push(`- ${startLine + idx} | ${line}`);
  });
  suggLines.forEach((line, idx) => {
    if (line === "" && suggLines.length === 1) return;
    out.push(`+ ${startLine + idx} | ${line}`);
  });
  return out.join("\n");
}

function checkPackageImports(suggestedCode, declaredDeps) {
  if (!declaredDeps || declaredDeps.size === 0) return { ok: true };
  const importRegex = /(?:import\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\))/g;
  const missing = [];
  let match;

  while ((match = importRegex.exec(suggestedCode)) !== null) {
    const spec = match[1] || match[2];
    if (!spec || spec.startsWith(".") || spec.startsWith("/") || spec.startsWith("@/") || spec.startsWith("~/")) {
      continue;
    }
    if (NODE_BUILTINS.has(spec)) continue;

    const pkgName = spec.startsWith("@")
      ? spec.split("/").slice(0, 2).join("/")
      : spec.split("/")[0];

    if (!declaredDeps.has(pkgName)) {
      missing.push(pkgName);
    }
  }

  if (missing.length > 0) {
    return {
      ok: false,
      reason: `Introduced undeclared npm package(s): ${missing.join(", ")}`,
    };
  }
  return { ok: true };
}

async function runNodeSyntaxCheck(sourceCode, isModule = true) {
  const ext = isModule ? ".mjs" : ".cjs";
  const tmpFile = path.join(
    os.tmpdir(),
    `deployai-val-${crypto.randomBytes(8).toString("hex")}${ext}`
  );
  try {
    await fs.writeFile(tmpFile, sourceCode, "utf8");
    await execFileAsync(process.execPath, ["--check", tmpFile], {
      timeout: 3000,
      windowsHide: true,
    });
    return { ok: true };
  } catch (err) {
    const rawMsg = String(err?.stderr || err?.message || "Syntax check failed");
    const firstLine = rawMsg.split(/\r?\n/).find((l) => l.trim().length > 0) || "Syntax error";
    return { ok: false, reason: firstLine.slice(0, 200) };
  } finally {
    await fs.unlink(tmpFile).catch(() => {});
  }
}

/**
 * Checks bracket/brace/paren balance cleanly for JSX/TSX or non-JS files where full compilation
 * requires project tsconfig/JSX runtime plugins.
 */
function checkBalancedDelimiters(code) {
  const stack = [];
  const pairs = { "(": ")", "[": "]", "{": "}" };
  const closing = new Set([")", "]", "}"]);
  let inString = null;
  let escaped = false;

  for (let i = 0; i < code.length; i += 1) {
    const ch = code[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escaped = true;
      continue;
    }
    if (inString) {
      if (ch === inString) inString = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      inString = ch;
      continue;
    }
    if (pairs[ch]) {
      stack.push(pairs[ch]);
    } else if (closing.has(ch)) {
      if (stack.pop() !== ch) {
        return { ok: false, reason: `Unbalanced delimiter "${ch}"` };
      }
    }
  }
  if (stack.length > 0) {
    return { ok: false, reason: "Unclosed bracket or brace in patched code" };
  }
  return { ok: true };
}

/**
 * Validates a complete file's syntax, JSON/JS/TS structure, and optional declared npm imports
 * before writing or committing an AI-synthesized fix to GitHub.
 */
export async function validateFullFileContent({ filePath, content, declaredDeps = null }) {
  const checks = [];
  const cleanPath = String(filePath || "").trim();
  const source = String(content || "");

  if (!cleanPath || !source.trim()) {
    return { ok: false, checks, reason: "Empty file path or empty generated content." };
  }

  const ext = path.extname(cleanPath).toLowerCase();
  if (ext === ".json") {
    try {
      JSON.parse(source);
      checks.push("JSON syntax valid");
      return { ok: true, checks };
    } catch (jsonErr) {
      return { ok: false, checks, reason: `Invalid JSON: ${jsonErr.message}` };
    }
  }

  if (declaredDeps && declaredDeps.size > 0 && /\.(js|mjs|cjs|ts|tsx|jsx|mts|cts)$/i.test(cleanPath)) {
    const pkgCheck = checkPackageImports(source, declaredDeps);
    if (!pkgCheck.ok) {
      return { ok: false, checks, reason: pkgCheck.reason };
    }
    checks.push("Package imports verified");
  }

  if (ext === ".js" || ext === ".mjs" || ext === ".cjs") {
    const isCjs = ext === ".cjs" || (!source.includes("import ") && !source.includes("export "));
    const res = await runNodeSyntaxCheck(source, !isCjs);
    if (!res.ok) return { ok: false, checks, reason: res.reason };
    checks.push("Node V8 syntax verified");
  } else if (ext === ".ts" || ext === ".mts" || ext === ".cts") {
    try {
      const stripped = stripTypeScriptTypes(source, { mode: "strip" });
      const res = await runNodeSyntaxCheck(stripped, true);
      if (!res.ok) return { ok: false, checks, reason: res.reason };
      checks.push("TypeScript + V8 syntax verified");
    } catch (tsErr) {
      return { ok: false, checks, reason: `TS syntax error: ${tsErr.message}` };
    }
  } else if (ext === ".tsx" || ext === ".jsx" || ext === ".css" || ext === ".scss") {
    const balance = checkBalancedDelimiters(source);
    if (!balance.ok) return { ok: false, checks, reason: balance.reason };
    checks.push("Delimiter balance verified");
  }

  return { ok: true, checks };
}

/**
 * Validates an AI-generated code finding against the real head file content, PR diff hunks,
 * project package dependencies, and syntax/type verification.
 */
export async function validateFindingCandidate({
  finding,
  fileContent,
  patchText,
  declaredDeps,
}) {
  const checks = [];
  const filePath = String(finding?.filePath || "").trim();
  const startLine = Number.parseInt(finding?.startLine, 10);
  const endLine = Number.parseInt(finding?.endLine || finding?.startLine, 10);
  const suggestedCode = typeof finding?.suggestedCode === "string" ? finding.suggestedCode : "";

  if (!filePath || !Number.isInteger(startLine) || startLine < 1 || !Number.isInteger(endLine) || endLine < startLine) {
    return {
      validationStatus: "rejected",
      validationChecks: [],
      validationDetails: "Invalid line range returned by model",
      originalCode: "",
      diffPreview: "",
    };
  }

  if (!fileContent || typeof fileContent !== "string") {
    return {
      validationStatus: "rejected",
      validationChecks: [],
      validationDetails: "Target file source could not be loaded for verification",
      originalCode: "",
      diffPreview: "",
    };
  }

  // 1. Diff Hunk Anchor Check
  const validPatchLines = extractValidPatchLines(patchText);
  if (validPatchLines.size > 0) {
    let touchesPatch = false;
    for (let l = startLine; l <= endLine; l += 1) {
      if (validPatchLines.has(l)) {
        touchesPatch = true;
        break;
      }
    }
    if (!touchesPatch) {
      // Allow nearby context within 3 lines of changed hunks
      for (let l = Math.max(1, startLine - 3); l <= endLine + 3; l += 1) {
        if (validPatchLines.has(l)) {
          touchesPatch = true;
          break;
        }
      }
    }
    if (!touchesPatch) {
      return {
        validationStatus: "rejected",
        validationChecks: [],
        validationDetails: `Line range ${startLine}-${endLine} does not align with PR diff hunks`,
        originalCode: "",
        diffPreview: "",
      };
    }
    checks.push("Diff hunk aligned");
  }

  const fileLines = fileContent.split(/\r?\n/);
  if (endLine > fileLines.length) {
    return {
      validationStatus: "rejected",
      validationChecks: checks,
      validationDetails: `Line ${endLine} exceeds file length (${fileLines.length})`,
      originalCode: "",
      diffPreview: "",
    };
  }

  const originalSlice = fileLines.slice(startLine - 1, endLine).join("\n");
  checks.push("Source lines verified");

  // If advice-only without concrete replacement code, mark unverified informational if grounded
  if (!suggestedCode.trim()) {
    return {
      validationStatus: "unverified",
      validationChecks: checks,
      validationDetails: "Informational finding anchored to verified source lines",
      originalCode: originalSlice,
      sanitizedSuggestedCode: "",
      diffPreview: "",
    };
  }

  // Strip accidentally echoed neighbor line after endLine & align leading indentation on line 0
  let suggLines = suggestedCode.split(/\r?\n/);
  if (
    suggLines.length > 1 &&
    endLine < fileLines.length &&
    suggLines[suggLines.length - 1].trim() !== "" &&
    suggLines[suggLines.length - 1].trim() === fileLines[endLine].trim() &&
    fileLines[endLine - 1].trim() !== fileLines[endLine].trim()
  ) {
    suggLines = suggLines.slice(0, -1);
  }
  const origIndent = (fileLines[startLine - 1].match(/^(\s*)/)?.[1]) || "";
  if (suggLines.length > 0 && origIndent && !/^\s/.test(suggLines[0])) {
    suggLines[0] = origIndent + suggLines[0];
  }
  const cleanSuggestedCode = suggLines.join("\n");

  // 2. Package Dependency Verification
  const pkgCheck = checkPackageImports(cleanSuggestedCode, declaredDeps);
  if (!pkgCheck.ok) {
    return {
      validationStatus: "rejected",
      validationChecks: checks,
      validationDetails: pkgCheck.reason,
      originalCode: originalSlice,
      sanitizedSuggestedCode: cleanSuggestedCode,
      diffPreview: "",
    };
  }
  if (declaredDeps && declaredDeps.size > 0) {
    checks.push("Imports verified");
  }

  // 3. Splice patch into full file in memory & run real syntax check
  const patchedLines = [
    ...fileLines.slice(0, startLine - 1),
    ...cleanSuggestedCode.split(/\r?\n/),
    ...fileLines.slice(endLine),
  ];
  const patchedFullSource = patchedLines.join("\n");
  const ext = path.extname(filePath).toLowerCase();

  let syntaxResult = { ok: true };
  if (ext === ".json") {
    try {
      JSON.parse(patchedFullSource);
      checks.push("JSON valid");
    } catch (jsonErr) {
      syntaxResult = { ok: false, reason: `Invalid JSON: ${jsonErr.message}` };
    }
  } else if (ext === ".js" || ext === ".mjs" || ext === ".cjs") {
    const isCjs = ext === ".cjs" || (!patchedFullSource.includes("import ") && !patchedFullSource.includes("export "));
    syntaxResult = await runNodeSyntaxCheck(patchedFullSource, !isCjs);
    if (syntaxResult.ok) checks.push("Node V8 syntax verified");
  } else if (ext === ".ts" || ext === ".mts" || ext === ".cts") {
    try {
      const stripped = stripTypeScriptTypes(patchedFullSource, { mode: "strip" });
      syntaxResult = await runNodeSyntaxCheck(stripped, true);
      if (syntaxResult.ok) checks.push("TypeScript + V8 syntax verified");
    } catch (tsErr) {
      syntaxResult = { ok: false, reason: `TS syntax error: ${tsErr.message}` };
    }
  } else if (ext === ".tsx" || ext === ".jsx") {
    const balance = checkBalancedDelimiters(patchedFullSource);
    if (!balance.ok) {
      syntaxResult = balance;
    } else {
      checks.push("TSX/JSX structure verified");
    }
  } else {
    const balance = checkBalancedDelimiters(patchedFullSource);
    if (!balance.ok) {
      syntaxResult = balance;
    } else {
      checks.push("Patch syntax verified");
    }
  }

  if (!syntaxResult.ok) {
    return {
      validationStatus: "rejected",
      validationChecks: checks,
      validationDetails: syntaxResult.reason,
      originalCode: originalSlice,
      sanitizedSuggestedCode: cleanSuggestedCode,
      diffPreview: buildDiffPreview(startLine, originalSlice, cleanSuggestedCode),
    };
  }

  return {
    validationStatus: "verified",
    validationChecks: checks,
    validationDetails: "Patched file passed anchor, import, and syntax verification",
    originalCode: originalSlice,
    sanitizedSuggestedCode: cleanSuggestedCode,
    diffPreview: buildDiffPreview(startLine, originalSlice, cleanSuggestedCode),
  };
}
