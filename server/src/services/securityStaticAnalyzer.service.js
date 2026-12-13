import crypto from "crypto";
import path from "path";

const SECRET_RULES = [
  {
    id: "aws_access_key",
    title: "Hardcoded AWS Access Key ID",
    severity: "critical",
    regex: /\b(AKIA[0-9A-Z]{16})\b/g,
  },
  {
    id: "github_pat",
    title: "Hardcoded GitHub Personal Access Token",
    severity: "critical",
    regex: /\b(gh[pousr]_[A-Za-z0-9_]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/g,
  },
  {
    id: "stripe_live_key",
    title: "Hardcoded Stripe Live Secret Key",
    severity: "critical",
    regex: /\b(sk_live_[0-9a-zA-Z]{20,}|rk_live_[0-9a-zA-Z]{20,})\b/g,
  },
  {
    id: "google_api_key",
    title: "Hardcoded Google / Gemini API Key",
    severity: "high",
    regex: /\b(AIza[0-9A-Za-z\-_]{35})\b/g,
  },
  {
    id: "resend_api_key",
    title: "Hardcoded Resend API Key",
    severity: "high",
    regex: /\b(re_[0-9a-zA-Z_]{24,})\b/g,
  },
  {
    id: "private_key_block",
    title: "Embedded Private Key Material",
    severity: "critical",
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/g,
  },
  {
    id: "db_uri_credentials",
    title: "Database Connection URI with Embedded Credentials",
    severity: "critical",
    regex: /(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis):\/\/[^:\s"'`]+:[^@\s"'`$]{4,}@[^\s"'`]+/gi,
  },
];

const PLACEHOLDER_HINTS = [
  "example", "placeholder", "your_", "<your", "changeme", "dummy", "test_key", "localhost", "127.0.0.1", "user:pass@", "xxxx",
];

function isLikelyPlaceholder(matchText, fullLine) {
  const lower = `${matchText} ${fullLine}`.toLowerCase();
  if (lower.includes("process.env.") || lower.includes("import.meta.env.")) return true;
  if (matchText.includes("${")) return true;
  return PLACEHOLDER_HINTS.some((h) => lower.includes(h));
}

export function buildFingerprint(projectId, filePath, category, anchorKey) {
  return crypto
    .createHash("sha256")
    .update(`${String(projectId)}::${String(filePath)}::${String(category)}::${String(anchorKey)}`)
    .digest("hex")
    .slice(0, 32);
}

/**
 * Deterministic high-precision credential scanner across all unpacked repo files.
 */
export function scanForHardcodedSecrets(filesMap, projectId) {
  const findings = [];
  for (const [filePath, content] of filesMap.entries()) {
    const lowerPath = filePath.toLowerCase();
    if (lowerPath.endsWith(".env.example") || lowerPath.endsWith(".md")) continue;

    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (!line || line.length > 800) continue;

      for (const rule of SECRET_RULES) {
        rule.regex.lastIndex = 0;
        const m = rule.regex.exec(line);
        if (m && !isLikelyPlaceholder(m[0], line)) {
          const lineNo = i + 1;
          findings.push({
            fingerprint: buildFingerprint(projectId, filePath, "credential_exposure", rule.id),
            severity: rule.severity,
            category: "credential_exposure",
            detectionMethod: "deterministic_secret",
            title: rule.title,
            filePath,
            startLine: lineNo,
            endLine: lineNo,
            relatedFiles: [filePath],
            callChain: [`${filePath}:${lineNo} (embedded credential literal)`],
            description: `Detected credential pattern (${rule.title}) hardcoded directly in ${filePath} at line ${lineNo}. Hardcoded secrets committed to git can be extracted from history or client bundles.`,
            attackVector: "Repository read access, build logs, or public client bundle inspection exposes the raw credential for unauthorized API/database access.",
            remediation: "Revoke/rotate the exposed credential immediately, remove it from source control, and load it from environment variables instead.",
            originalCode: line,
            suggestedCode: "",
            validationStatus: "verified",
            validationChecks: ["Deterministic secret rule matched", "Placeholder filter passed"],
          });
        }
      }
    }
  }
  return findings;
}

/**
 * Parses package.json dependencies and queries OSV.dev batch vulnerability database.
 */
export async function scanDependenciesWithOsv(filesMap, projectId) {
  const queries = [];
  const queryMeta = [];

  for (const [filePath, content] of filesMap.entries()) {
    if (path.basename(filePath) === "package.json") {
      try {
        const pkg = JSON.parse(content);
        const fileLines = content.split(/\r?\n/);
        const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
        for (const [name, rawVer] of Object.entries(allDeps)) {
          const cleanVer = String(rawVer || "").replace(/^[\^~>=<\s]+/, "").split(" ")[0];
          if (!cleanVer || !/^\d+\.\d+/.test(cleanVer) || queries.length >= 120) continue;
          const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const lineIdx = fileLines.findIndex((l) => new RegExp(`"${escapedName}"\\s*:`).test(l));
          queries.push({
            package: { name, ecosystem: "npm" },
            version: cleanVer,
          });
          queryMeta.push({
            name,
            version: cleanVer,
            rawVer: String(rawVer || ""),
            filePath,
            ecosystem: "npm",
            lineNo: lineIdx !== -1 ? lineIdx + 1 : 1,
            originalLine: lineIdx !== -1 ? fileLines[lineIdx] : `"${name}": "${rawVer}"`,
          });
        }
      } catch {}
    } else if (path.basename(filePath) === "requirements.txt") {
      const lines = content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const match = line.trim().match(/^([A-Za-z0-9_.\-]+)==([0-9][A-Za-z0-9.\-]*)/);
        if (match && queries.length < 120) {
          queries.push({ package: { name: match[1], ecosystem: "PyPI" }, version: match[2] });
          queryMeta.push({
            name: match[1],
            version: match[2],
            rawVer: match[2],
            filePath,
            ecosystem: "PyPI",
            lineNo: i + 1,
            originalLine: line,
          });
        }
      }
    }
  }

  if (queries.length === 0) {
    return { dependenciesCheckedCount: 0, findings: [] };
  }

  const findings = [];
  try {
    const batchRes = await fetch("https://api.osv.dev/v1/querybatch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ queries }),
      signal: AbortSignal.timeout(12000),
    });
    if (!batchRes.ok) {
      return { dependenciesCheckedCount: queries.length, findings: [] };
    }
    const batchData = await batchRes.json();
    const results = Array.isArray(batchData?.results) ? batchData.results : [];

    // Fetch details for up to 15 matched CVE advisories to keep latency crisp
    const detailTasks = [];
    for (let i = 0; i < results.length; i += 1) {
      const vulns = results[i]?.vulns;
      if (Array.isArray(vulns) && vulns.length > 0 && detailTasks.length < 15) {
        detailTasks.push({ meta: queryMeta[i], vulnId: vulns[0].id, totalCount: vulns.length });
      }
    }

    await Promise.all(
      detailTasks.map(async (item) => {
        try {
          const advRes = await fetch(`https://api.osv.dev/v1/vulns/${encodeURIComponent(item.vulnId)}`, {
            signal: AbortSignal.timeout(8000),
          });
          if (!advRes.ok) return;
          const adv = await advRes.json();

          let severity = "medium";
          const dbSev = String(adv.database_specific?.severity || "").toLowerCase();
          if (dbSev === "critical" || dbSev === "high" || dbSev === "low") {
            severity = dbSev;
          }

          let fixedVersion = null;
          for (const aff of adv.affected || []) {
            for (const rng of aff.ranges || []) {
              const fixedEv = (rng.events || []).find((e) => e.fixed);
              if (fixedEv?.fixed) {
                fixedVersion = fixedEv.fixed;
                break;
              }
            }
            if (fixedVersion) break;
          }

          let suggestedPatchLine = "";
          if (fixedVersion && item.meta.lineNo >= 1) {
            if (item.meta.ecosystem === "npm") {
              const rangePrefix = item.meta.rawVer.startsWith("~")
                ? "~"
                : item.meta.rawVer.startsWith("^")
                  ? "^"
                  : "^";
              const bumped = `${rangePrefix}${fixedVersion}`;
              const escapedRaw = item.meta.rawVer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              const candidateLine = item.meta.originalLine.replace(
                new RegExp(`"${escapedRaw}"`),
                `"${bumped}"`
              );
              if (candidateLine !== item.meta.originalLine) {
                suggestedPatchLine = candidateLine;
              }
            } else if (item.meta.ecosystem === "PyPI") {
              suggestedPatchLine = `${item.meta.name}==${fixedVersion}`;
            }
          }

          const cveAlias = (adv.aliases || []).find((a) => String(a).startsWith("CVE-")) || adv.id;
          findings.push({
            fingerprint: buildFingerprint(projectId, item.meta.filePath, "cve_dependency", `${item.meta.name}:${adv.id}`),
            severity,
            category: "cve_dependency",
            detectionMethod: "osv_cve",
            title: `Vulnerable dependency ${item.meta.name}@${item.meta.version} (${cveAlias})`,
            filePath: item.meta.filePath,
            startLine: item.meta.lineNo || 1,
            endLine: item.meta.lineNo || 1,
            relatedFiles: [item.meta.filePath],
            callChain: [`${item.meta.filePath}:${item.meta.lineNo || 1} -> ${item.meta.name}@${item.meta.version} -> ${cveAlias}`],
            description: `${adv.summary || adv.details?.slice(0, 360) || "Known security advisory reported in OSV database."}${
              item.totalCount > 1 ? ` (${item.totalCount} advisories matched for this package.)` : ""
            }`,
            attackVector: "Supply-chain or runtime exploitation of known vulnerable third-party library behavior.",
            remediation: fixedVersion
              ? `Upgrade ${item.meta.name} to >= ${fixedVersion} and re-run dependency installation.`
              : `Review ${cveAlias} advisory and upgrade ${item.meta.name} to a patched release.`,
            cveId: cveAlias,
            fixedVersion,
            originalCode: item.meta.originalLine || `"${item.meta.name}": "${item.meta.version}"`,
            suggestedCode: suggestedPatchLine,
            validationStatus: "verified",
            validationChecks: suggestedPatchLine
              ? ["OSV.dev CVE advisory matched", "Dependency bump line verified"]
              : ["OSV.dev CVE advisory matched"],
          });
        } catch {}
      })
    );
  } catch (err) {
    console.warn("[SecurityScanner] OSV batch lookup warning:", err.message);
  }

  return { dependenciesCheckedCount: queries.length, findings };
}

function resolveImportPath(fromFile, spec, filesMap) {
  if (!spec) return null;
  const exts = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", "/index.ts", "/index.tsx", "/index.js"];

  let baseResolved = null;
  if (spec.startsWith("@/")) {
    const sub = spec.slice(2);
    for (const rootPrefix of ["", "client/", "src/", "app/"]) {
      for (const ext of exts) {
        const candidate = `${rootPrefix}${sub}${ext}`.replace(/\/+/g, "/");
        if (filesMap.has(candidate)) return candidate;
      }
    }
    return null;
  }

  if (spec.startsWith(".")) {
    const dir = path.posix.dirname(fromFile);
    baseResolved = path.posix.normalize(path.posix.join(dir, spec));
    for (const ext of exts) {
      const candidate = `${baseResolved}${ext}`;
      if (filesMap.has(candidate)) return candidate;
    }
  }
  return null;
}

const SINK_PATTERNS = [
  { name: "dynamic_exec", rx: /\b(eval|new\s+Function|child_process|execSync|exec\(|spawn\()/ },
  { name: "raw_sql_or_nosql", rx: /(\$where|\$regex|query\s*\(\s*`[^`]*\$\{|\.raw\s*\()/ },
  { name: "html_xss_sink", rx: /(dangerouslySetInnerHTML|\.innerHTML\s*=|document\.write\()/ },
  { name: "ssrf_or_redirect", rx: /(res\.redirect\s*\(|fetch\s*\(\s*[^"'`)]|axios\.(?:get|post|request)\s*\(\s*[^"'`{])/ },
  { name: "auth_or_crypto", rx: /(jwt\.(?:decode|verify)|createHmac|timingSafeEqual|bcrypt|req\.user|requireAuth|getServerSession|cookies\()/ },
  { name: "db_mutation_req_body", rx: /(\.create\s*\(\s*req\.body|\.update(?:One|Many)?\s*\([^)]*req\.body|findByIdAndUpdate\s*\([^)]*req\.body|Object\.assign\s*\([^)]*req\.body)/ },
  { name: "fs_path_sink", rx: /(fs\.(?:readFile|writeFile|unlink|readdir)|path\.join\s*\([^)]*req\.)/ },
  { name: "public_env_ref", rx: /(NEXT_PUBLIC_|VITE_)/ },
];

/**
 * Builds a Cross-File Security Graph & constructs cohesive Multi-File Trace Bundles
 * grouping Entry Points (API routes, controllers, middleware) with their imported helpers & models.
 */
export function buildMultiFileSecurityBundles(filesMap, { maxBundles = 8, maxFilesPerBundle = 5, maxBundleChars = 32000 } = {}) {
  const codeExts = new Set([".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".jsx", ".tsx", ".py", ".go"]);
  const fileMeta = new Map();

  for (const [filePath, content] of filesMap.entries()) {
    const ext = path.extname(filePath).toLowerCase();
    if (!codeExts.has(ext)) continue;

    const imports = [];
    const importRx = /(?:import\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\))/g;
    let m;
    while ((m = importRx.exec(content)) !== null) {
      const target = resolveImportPath(filePath, m[1] || m[2], filesMap);
      if (target && target !== filePath) imports.push(target);
    }

    const sinks = [];
    for (const s of SINK_PATTERNS) {
      if (s.rx.test(content)) sinks.push(s.name);
    }

    const lower = filePath.toLowerCase();
    const isRouteOrController =
      lower.includes("/api/") ||
      lower.includes("route.") ||
      lower.includes("controller") ||
      lower.includes("middleware") ||
      lower.includes("auth") ||
      lower.includes("webhook") ||
      lower.includes("server.") ||
      lower.includes("app.");

    // Priority scoring: multi-sink routes + auth handlers + controllers with imports get audited first
    const score =
      sinks.length * 15 +
      imports.length * 4 +
      (isRouteOrController ? 20 : 0) +
      (sinks.includes("db_mutation_req_body") || sinks.includes("raw_sql_or_nosql") || sinks.includes("dynamic_exec") ? 25 : 0);

    fileMeta.set(filePath, {
      filePath,
      imports: [...new Set(imports)],
      sinks,
      isRouteOrController,
      score,
    });
  }

  // Locate global middleware / auth guard files to pair with routes automatically
  const globalAuthFiles = Array.from(fileMeta.keys())
    .filter((p) => {
      const l = p.toLowerCase();
      return l.endsWith("middleware.ts") || l.endsWith("middleware.js") || l.includes("auth.middleware");
    })
    .slice(0, 2);

  const rankedEntries = Array.from(fileMeta.values())
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score);

  const bundles = [];
  const usedPrimaries = new Set();

  for (const entry of rankedEntries) {
    if (bundles.length >= maxBundles) break;
    if (usedPrimaries.has(entry.filePath)) continue;

    const bundlePaths = [entry.filePath];
    usedPrimaries.add(entry.filePath);

    // Pull 1-hop imported helpers/models/controllers
    for (const imp of entry.imports) {
      if (bundlePaths.length >= maxFilesPerBundle) break;
      if (!bundlePaths.includes(imp)) {
        bundlePaths.push(imp);
        // Also expand 2nd-hop helper -> DB model/service if budget allows
        const hop2 = fileMeta.get(imp)?.imports || [];
        for (const h2 of hop2) {
          if (bundlePaths.length < maxFilesPerBundle && !bundlePaths.includes(h2)) {
            bundlePaths.push(h2);
          }
        }
      }
    }

    // Attach global middleware file to route/controller bundles when relevant
    if (entry.isRouteOrController) {
      for (const authFile of globalAuthFiles) {
        if (bundlePaths.length < maxFilesPerBundle && !bundlePaths.includes(authFile)) {
          bundlePaths.push(authFile);
        }
      }
    }

    let chars = 0;
    const bundleFiles = [];
    for (const p of bundlePaths) {
      const content = filesMap.get(p);
      if (!content) continue;
      const numbered = content
        .split(/\r?\n/)
        .slice(0, 420)
        .map((line, idx) => `${idx + 1}: ${line}`)
        .join("\n")
        .slice(0, 12000);
      if (chars + numbered.length > maxBundleChars && bundleFiles.length >= 1) break;
      chars += numbered.length;
      bundleFiles.push({
        filePath: p,
        numberedContent: numbered,
        sinks: fileMeta.get(p)?.sinks || [],
      });
    }

    if (bundleFiles.length > 0) {
      bundles.push({
        entryPath: entry.filePath,
        sinksDetected: [...new Set(bundleFiles.flatMap((f) => f.sinks))],
        files: bundleFiles,
      });
    }
  }

  return bundles;
}
