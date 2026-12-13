import { GoogleGenerativeAI } from "@google/generative-ai";
import { GitHubService } from "../providers/github.service.js";
import { BoundedCache } from "../../utils/BoundedCache.js";

const stackAnalysisCache = new BoundedCache(300);

const FIREWALL_SDK_VERSION = "^0.2.18";

const PACKAGE_PRIORITY = [
  "package.json",
  "server/package.json",
  "backend/package.json",
  "api/package.json",
  "client/package.json",
  "frontend/package.json",
  "web/package.json",
];

const EXPRESS_ENTRY_CANDIDATES = [
  "server/src/app.js",
  "server/src/app.ts",
  "server/src/index.js",
  "server/src/server.js",
  "server/app.js",
  "server/index.js",
  "server/server.js",
  "backend/src/app.js",
  "backend/src/index.js",
  "backend/app.js",
  "backend/server.js",
  "backend/index.js",
  "api/src/app.js",
  "api/index.js",
  "src/app.js",
  "src/app.ts",
  "src/server.js",
  "src/server.ts",
  "src/index.js",
  "src/index.ts",
  "app.js",
  "server.js",
  "index.js",
];

function sortPackageJsonPaths(allPaths) {
  const pkgPaths = allPaths.filter((p) => p === "package.json" || p.endsWith("/package.json"));
  pkgPaths.sort((a, b) => {
    const ia = PACKAGE_PRIORITY.indexOf(a);
    const ib = PACKAGE_PRIORITY.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.split("/").length - b.split("/").length;
  });
  return pkgPaths.slice(0, 6);
}

function resolveNearestPackageJson(pkgInfos, filePath) {
  const parts = String(filePath || "").split("/");
  parts.pop();
  while (parts.length > 0) {
    const candidate = `${parts.join("/")}/package.json`;
    const found = pkgInfos.find((p) => p.path === candidate);
    if (found) return found;
    parts.pop();
  }
  return pkgInfos.find((p) => p.path === "package.json") || null;
}

function getAllDeps(pkgJson) {
  return {
    ...(pkgJson?.dependencies || {}),
    ...(pkgJson?.devDependencies || {}),
  };
}

function detectNonJsStacks(allPaths) {
  const found = [];
  if (allPaths.some((p) => p.endsWith("requirements.txt") || p.endsWith("pyproject.toml") || p.endsWith("manage.py") || p.endsWith("Pipfile"))) {
    found.push("Python");
  }
  if (allPaths.some((p) => p.endsWith("go.mod"))) {
    found.push("Go");
  }
  if (allPaths.some((p) => p.endsWith("Cargo.toml"))) {
    found.push("Rust");
  }
  if (allPaths.some((p) => p.endsWith("Gemfile"))) {
    found.push("Ruby");
  }
  if (allPaths.some((p) => p.endsWith("composer.json"))) {
    found.push("PHP");
  }
  if (allPaths.some((p) => p.endsWith("pom.xml") || p.endsWith("build.gradle"))) {
    found.push("Java");
  }
  return found;
}

function extractExpressAppLocation(code) {
  if (!code) return null;
  const assignRe = /^([ \t]*)(const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*express\s*\(\s*\)\s*;?/m;
  const match = assignRe.exec(code);
  if (!match) return null;
  return {
    appVar: match[3],
    matchText: match[0],
    matchIndex: match.index,
  };
}

function isEsmCode(code, pkgInfo) {
  if (pkgInfo?.json?.type === "module") return true;
  if (/^\s*import\s+.+\s+from\s+["']/m.test(code || "")) return true;
  if (/^\s*export\s+(default|const|function|async)/m.test(code || "")) return true;
  return false;
}

export function injectFirewallIntoNextMiddleware(existingCode, projectId) {
  const safeProjectId = JSON.stringify(String(projectId));
  if (existingCode.includes("withFirewall") && existingCode.includes("@swapnil454/tracepilot/firewall")) {
    return { alreadyPresent: true, content: existingCode };
  }

  let code = existingCode;
  const importLine = `import { withFirewall } from "@swapnil454/tracepilot/firewall";`;
  if (!code.includes("@swapnil454/tracepilot/firewall")) {
    const firstImport = /^import\s/m.exec(code);
    if (firstImport) {
      code = `${code.slice(0, firstImport.index)}${importLine}\n${code.slice(firstImport.index)}`;
    } else {
      code = `${importLine}\n${code}`;
    }
  }

  // Case 1: export async function middleware(req) { ... } or proxy(req)
  const fnDeclRe = /export\s+(async\s+)?function\s+(middleware|proxy)\s*\(([^)]*)\)/;
  const fnMatch = fnDeclRe.exec(code);
  if (fnMatch) {
    const fnName = fnMatch[2];
    const asyncKw = fnMatch[1] || "";
    const replacement = `${asyncKw}function _baseMiddleware(${fnMatch[3]})`;
    code = code.replace(fnMatch[0], replacement);
    code += `\nexport const ${fnName} = withFirewall(_baseMiddleware, {\n  projectId: ${safeProjectId},\n  policyRefreshMs: 15000,\n  failOpen: true,\n});\n`;
    return { alreadyPresent: false, content: code };
  }

  // Case 2: export default function middleware(req) { ... }
  const defaultFnRe = /export\s+default\s+(async\s+)?function(\s+[A-Za-z0-9_$]+)?\s*\(([^)]*)\)/;
  const defMatch = defaultFnRe.exec(code);
  if (defMatch) {
    const asyncKw = defMatch[1] || "";
    code = code.replace(defMatch[0], `${asyncKw}function _baseMiddleware(${defMatch[3]})`);
    code += `\nexport default withFirewall(_baseMiddleware, {\n  projectId: ${safeProjectId},\n  policyRefreshMs: 15000,\n  failOpen: true,\n});\n`;
    return { alreadyPresent: false, content: code };
  }

  // Case 3: export const middleware = ...
  const constMwRe = /export\s+const\s+(middleware|proxy)\s*=\s*([^\n;]+)/;
  const constMatch = constMwRe.exec(code);
  if (constMatch) {
    const fnName = constMatch[1];
    const expr = constMatch[2].trim();
    if (!expr.endsWith("{") && !expr.endsWith("=>")) {
      code = code.replace(
        constMatch[0],
        `export const ${fnName} = withFirewall(${expr}, { projectId: ${safeProjectId}, policyRefreshMs: 15000, failOpen: true })`
      );
      return { alreadyPresent: false, content: code };
    }
  }

  return {
    alreadyPresent: false,
    cannotAutoPatch: true,
    content: existingCode,
    reason: "Custom middleware export syntax detected — manual wrap with withFirewall(...) recommended to avoid breaking custom handlers.",
  };
}

export function injectFirewallIntoExpressEntry(existingCode, projectId, pkgInfo) {
  const safeProjectId = JSON.stringify(String(projectId));
  if (existingCode.includes("createFirewallMiddleware") && existingCode.includes("@swapnil454/tracepilot/firewall")) {
    return { alreadyPresent: true, content: existingCode };
  }

  const appLoc = extractExpressAppLocation(existingCode);
  if (!appLoc) {
    return {
      alreadyPresent: false,
      cannotAutoPatch: true,
      content: existingCode,
      reason: "Express initialization `express()` not found directly in entry file.",
    };
  }

  const esm = isEsmCode(existingCode, pkgInfo);
  const importLine = esm
    ? `import { createFirewallMiddleware } from "@swapnil454/tracepilot/firewall";`
    : `const { createFirewallMiddleware } = require("@swapnil454/tracepilot/firewall");`;

  const middlewareCall = `\n${appLoc.appVar}.use(createFirewallMiddleware({\n  projectId: ${safeProjectId},\n  policyRefreshMs: 15000,\n  failOpen: true,\n}));`;

  // Insert middleware after trust proxy / cors if configured near app creation, otherwise right after app = express()
  let insertAt = appLoc.matchIndex + appLoc.matchText.length;
  const headWindow = existingCode.slice(insertAt, insertAt + 1200);
  const escVar = appLoc.appVar.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const cfgRe = new RegExp(
    `^\\s*${escVar}\\.(?:set\\(\\s*['"]trust proxy['"]|use\\(\\s*(?:cors|cookieParser|express\\.(?:json|urlencoded)))`,
    ""
  );
  const lines = headWindow.split("\n");
  let scannedLen = 0;
  let lastConfigEnd = 0;
  for (const line of lines) {
    const lineLenWithNl = line.length + 1;
    if (cfgRe.test(line)) {
      lastConfigEnd = scannedLen + line.length;
    } else if (new RegExp(`^\\s*${escVar}\\.(?:get|post|put|patch|delete|all)\\(`).test(line)) {
      break;
    }
    scannedLen += lineLenWithNl;
  }
  if (lastConfigEnd > 0) {
    insertAt += lastConfigEnd;
  }

  let updated = `${existingCode.slice(0, insertAt)}${middlewareCall}${existingCode.slice(insertAt)}`;

  if (!updated.includes("@swapnil454/tracepilot/firewall")) {
    if (esm) {
      const importMatches = [...updated.matchAll(/^import\s[^\n]*\n/gm)];
      if (importMatches.length > 0) {
        const last = importMatches[importMatches.length - 1];
        const pos = last.index + last[0].length;
        updated = `${updated.slice(0, pos)}${importLine}\n${updated.slice(pos)}`;
      } else {
        updated = `${importLine}\n${updated}`;
      }
    } else {
      const reqMatches = [...updated.matchAll(/^const\s+[^\n]*require\([^\n]*\n/gm)];
      if (reqMatches.length > 0) {
        const last = reqMatches[reqMatches.length - 1];
        const pos = last.index + last[0].length;
        updated = `${updated.slice(0, pos)}${importLine}\n${updated.slice(pos)}`;
      } else {
        updated = `${importLine}\n${updated}`;
      }
    }
  }

  return { alreadyPresent: false, content: updated };
}

async function runGeminiStackReview({
  projectName,
  detectedFrameworks,
  nonJsStacks,
  suitability,
  recommendedStrategy,
  packageSummaries,
  repoTreeSample,
  targetFiles,
  alreadyConfigured,
  platforms,
}) {
  if (!process.env.GEMINI_API_KEY) return null;

  try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 450,
        responseMimeType: "application/json",
      },
    });

    const prompt = `Analyze this real software repository for WAF / Firewall SDK (@swapnil454/tracepilot/firewall) compatibility.
Do NOT invent files not listed. Note: @swapnil454/tracepilot/firewall ONLY supports Next.js Middleware (Edge/Node) and Express.js servers. Pure Vite/React client SPAs, static HTML, Python, Go, Rust, PHP, etc. CANNOT enforce WAF rate limits or IP blocks inside client JS or unsupported runtimes.

Project: ${projectName}
Platforms configured: frontend=${platforms.frontend || "none"}, backend=${platforms.backend || "none"}
Detected JS/TS packages: ${JSON.stringify(packageSummaries)}
Detected Non-JS runtimes: ${JSON.stringify(nonJsStacks)}
Heuristic assessment: suitability=${suitability}, strategy=${recommendedStrategy}, frameworks=${detectedFrameworks.join(", ") || "none"}, alreadyConfigured=${alreadyConfigured}
Candidate target files: ${JSON.stringify(targetFiles)}
Repository paths sample (${repoTreeSample.length}): ${JSON.stringify(repoTreeSample)}

Return JSON strictly with these keys:
{
  "stackSummary": "concise 1-sentence stack description naming real folders/frameworks",
  "explanation": "2-3 honest sentences explaining whether this stack can run live WAF middleware and why",
  "recommendedSteps": ["up to 3 short, practical next steps specific to this repo"],
  "warnings": ["up to 2 short caveats such as client-only limits, trust proxy, or Vercel Hobby sync"]
}`;

    const timerPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Gemini timeout")), 5500)
    );
    const result = await Promise.race([model.generateContent(prompt), timerPromise]);
    const text = result?.response?.text?.();
    if (!text) return null;
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      stackSummary: typeof parsed.stackSummary === "string" ? parsed.stackSummary : null,
      explanation: typeof parsed.explanation === "string" ? parsed.explanation : null,
      recommendedSteps: Array.isArray(parsed.recommendedSteps) ? parsed.recommendedSteps.slice(0, 3) : [],
      warnings: Array.isArray(parsed.warnings) ? parsed.warnings.slice(0, 2) : [],
      aiPowered: true,
    };
  } catch {
    return null;
  }
}

export async function analyzeFirewallRepository(project, githubToken, { force = false } = {}) {
  let owner = project.repoOwner;
  let repo = project.repoName;
  if ((!owner || !repo) && project.repoFullName?.includes("/")) {
    [owner, repo] = project.repoFullName.split("/");
  }
  if (!owner || !repo) {
    throw new Error("Project does not have a linked GitHub repository.");
  }

  const gh = new GitHubService(githubToken);
  const baseBranch =
    project.selectedBranch || project.defaultBranch || (await gh.getDefaultBranch(owner, repo));
  const baseSha = await gh.getBranchSha(owner, repo, baseBranch);

  const cacheKey = `${project._id}:${baseBranch}:${baseSha}`;
  if (!force) {
    const cached = stackAnalysisCache.get(cacheKey);
    if (cached) return cached;
  }

  const rawPaths = await gh.getRepoTree(owner, repo, baseSha);
  const allPaths = Array.isArray(rawPaths)
    ? rawPaths.map((item) => (typeof item === "string" ? item : item?.path)).filter(Boolean)
    : [];

  const pkgPaths = sortPackageJsonPaths(allPaths);
  const pkgFiles = await Promise.all(
    pkgPaths.map(async (p) => {
      const f = await gh.getFileContent(owner, repo, p, baseBranch);
      if (!f?.content) return null;
      try {
        return { path: p, sha: f.sha, raw: f.content, json: JSON.parse(f.content) };
      } catch {
        return null;
      }
    })
  );
  const pkgInfos = pkgFiles.filter(Boolean);

  const nonJsStacks = detectNonJsStacks(allPaths);
  const detectedFrameworks = [];
  let nextPkg = null;
  let expressPkg = null;
  let otherNodeBackend = null;
  let spaPkg = null;

  for (const pkg of pkgInfos) {
    const deps = getAllDeps(pkg.json);
    const dir = pkg.path === "package.json" ? "" : `${pkg.path.replace(/package\.json$/, "")}`;
    const labelPrefix = dir ? `${dir}` : "root";

    if (deps.next) {
      nextPkg = pkg;
      detectedFrameworks.push(`Next.js (${deps.next}) in ${labelPrefix}`);
    }
    if (deps.express) {
      expressPkg = pkg;
      detectedFrameworks.push(`Express (${deps.express}) in ${labelPrefix}`);
    } else if (deps.fastify || deps.hono || deps.koa || deps["@nestjs/core"]) {
      const fwName = deps.fastify ? "Fastify" : deps.hono ? "Hono" : deps.koa ? "Koa" : "NestJS";
      otherNodeBackend = { pkg, framework: fwName };
      detectedFrameworks.push(`${fwName} in ${labelPrefix}`);
    }
    if ((deps.vite || deps["react-scripts"] || deps.react || deps.vue || deps.svelte) && !deps.next) {
      const spaName = deps.vite ? "Vite" : deps["react-scripts"] ? "Create React App" : "SPA";
      if (!spaPkg) spaPkg = { pkg, name: spaName };
      if (!deps.express && !deps.fastify && !deps.hono) {
        detectedFrameworks.push(`${spaName} Frontend in ${labelPrefix}`);
      }
    }
  }

  // Also check next.config.* even if package.json wasn't in shallow top 6
  const nextConfigPath = allPaths.find((p) => /(^|\/)next\.config\.(ts|mjs|js|cjs)$/.test(p)) || null;
  if (nextConfigPath && !nextPkg) {
    nextPkg = resolveNearestPackageJson(pkgInfos, nextConfigPath);
    detectedFrameworks.push(`Next.js (${nextConfigPath})`);
  }

  // Locate Next.js existing middleware / proxy or planned file path
  let nextTargetFile = null;
  let nextExistingContent = null;
  let nextExistingSha = null;
  if (nextPkg || nextConfigPath) {
    const nextDir = nextConfigPath
      ? nextConfigPath.replace(/next\.config\.[^/]+$/, "")
      : nextPkg?.path === "package.json"
        ? ""
        : nextPkg.path.replace(/package\.json$/, "");

    const mwCandidates = [
      `${nextDir}src/middleware.ts`,
      `${nextDir}src/middleware.js`,
      `${nextDir}middleware.ts`,
      `${nextDir}middleware.js`,
      `${nextDir}src/proxy.ts`,
      `${nextDir}src/proxy.js`,
      `${nextDir}proxy.ts`,
      `${nextDir}proxy.js`,
    ];
    const foundMw = mwCandidates.find((c) => allPaths.includes(c));
    if (foundMw) {
      nextTargetFile = foundMw;
      const mwFile = await gh.getFileContent(owner, repo, foundMw, baseBranch);
      nextExistingContent = mwFile?.content || null;
      nextExistingSha = mwFile?.sha || null;
    } else {
      const hasSrcApp = allPaths.some((p) => p.startsWith(`${nextDir}src/app/`) || p.startsWith(`${nextDir}src/pages/`));
      const useTs = allPaths.some((p) => p.startsWith(nextDir) && (p.endsWith(".ts") || p.endsWith(".tsx")));
      nextTargetFile = `${nextDir}${hasSrcApp ? "src/" : ""}middleware.${useTs ? "ts" : "js"}`;
    }
  }

  // Locate Express entry file if expressPkg present
  let expressEntryPath = null;
  let expressEntryContent = null;
  let expressEntrySha = null;
  if (expressPkg) {
    const backendDir = expressPkg.path === "package.json" ? "" : expressPkg.path.replace(/package\.json$/, "");
    const orderedCandidates = [
      ...EXPRESS_ENTRY_CANDIDATES.filter((c) => c.startsWith(backendDir) && allPaths.includes(c)),
      ...allPaths.filter(
        (p) =>
          p.startsWith(backendDir) &&
          /(app|server|index)\.(js|mjs|cjs|ts)$/.test(p) &&
          !p.includes(".test.") &&
          !p.includes(".spec.")
      ),
    ];
    const uniqueCandidates = [...new Set(orderedCandidates)].slice(0, 4);
    for (const cand of uniqueCandidates) {
      const f = await gh.getFileContent(owner, repo, cand, baseBranch);
      if (f?.content && extractExpressAppLocation(f.content)) {
        expressEntryPath = cand;
        expressEntryContent = f.content;
        expressEntrySha = f.sha;
        break;
      }
    }
  }

  let suitability = "unsuitable";
  let recommendedStrategy = "not-applicable";
  let alreadyConfigured = false;
  let primaryPackageJson = null;
  let primaryTargetFile = null;
  const warnings = [];

  if (nextTargetFile && nextPkg) {
    suitability = "suitable";
    recommendedStrategy = "nextjs-middleware";
    primaryPackageJson = nextPkg;
    primaryTargetFile = nextTargetFile;
    if (nextExistingContent && nextExistingContent.includes("withFirewall")) {
      alreadyConfigured = true;
    }
    if (expressPkg) {
      warnings.push("Monorepo detected with both Next.js and Express — PR wires Next.js Edge Middleware; Express API routes can also mount createFirewallMiddleware separately.");
    }
  } else if (expressPkg && expressEntryPath) {
    suitability = "suitable";
    recommendedStrategy = "express-middleware";
    primaryPackageJson = expressPkg;
    primaryTargetFile = expressEntryPath;
    if (expressEntryContent && expressEntryContent.includes("createFirewallMiddleware")) {
      alreadyConfigured = true;
    }
    if (spaPkg) {
      warnings.push(`${spaPkg.name} frontend cannot enforce rate limits client-side — PR instruments your ${expressEntryPath} backend server directly.`);
    }
  } else if (expressPkg) {
    suitability = "partial";
    recommendedStrategy = "express-manual";
    primaryPackageJson = expressPkg;
    warnings.push("Express dependency detected, but `express()` initialization was not matched in standard entry files (app.js / server.js / index.js). Wire `createFirewallMiddleware` manually.");
  } else if (otherNodeBackend) {
    suitability = "partial";
    recommendedStrategy = "manual-node";
    primaryPackageJson = otherNodeBackend.pkg;
    warnings.push(`${otherNodeBackend.framework} backend detected. Use @swapnil454/tracepilot/firewall's evaluateFirewallRequest or Express adapter manually.`);
  } else if (nonJsStacks.length > 0) {
    suitability = "unsuitable";
    recommendedStrategy = "unsupported-runtime";
    warnings.push(`Detected ${nonJsStacks.join(", ")} project — @swapnil454/tracepilot/firewall runs only in Next.js Middleware or Node.js/Express.`);
  } else if (spaPkg || allPaths.some((p) => p.endsWith("index.html"))) {
    suitability = "unsuitable";
    recommendedStrategy = "client-only-spa";
    warnings.push("Pure client-side SPA / static site without a Node.js backend or Next.js Edge Middleware. Client browsers cannot enforce IP blocks or rate limits safely.");
  }

  const packageSummaries = pkgInfos.map((p) => {
    const deps = Object.keys(p.json?.dependencies || {});
    return {
      path: p.path,
      type: p.json?.type || "commonjs",
      topDeps: deps.slice(0, 18),
    };
  });

  const targetFiles = [primaryPackageJson?.path, primaryTargetFile].filter(Boolean);

  const deterministicExplanation =
    suitability === "suitable"
      ? recommendedStrategy === "nextjs-middleware"
        ? `Ready for live WAF protection via Next.js Middleware (${primaryTargetFile}) backed by ${primaryPackageJson?.path}.`
        : `Ready for live WAF & rate-limit protection by mounting createFirewallMiddleware inside ${primaryTargetFile} (${primaryPackageJson?.path}).`
      : suitability === "partial"
        ? `Backend Node runtime detected (${detectedFrameworks.join(", ")}), but automatic PR injection requires an explicit Express \`express()\` entrypoint or manual adapter setup.`
        : nonJsStacks.length > 0
          ? `This repository uses ${nonJsStacks.join(" / ")} without Next.js or Node.js/Express. @swapnil454/tracepilot/firewall enforces rules in Next.js Edge Middleware or Express servers, so SDK auto-setup is disabled for this stack. You can still use Page Integrity scans and platform WAF controls.`
          : `This repository appears to be a client-only static/SPA frontend (${detectedFrameworks.join(", ") || "HTML/JS"}) with no backend server or Next.js Middleware in the repo. Firewalls and rate limits must run server-side or at the edge; Page Integrity scanning and Analytics/Speed Insights remain supported.`;

  const deterministicSteps =
    suitability === "suitable"
      ? [
          `Add @swapnil454/tracepilot (${FIREWALL_SDK_VERSION}) to ${primaryPackageJson?.path}`,
          `Wire firewall policy enforcement in ${primaryTargetFile}`,
          `Merge the PR and redeploy — policy updates sync every 15s fail-open`,
        ]
      : suitability === "partial"
        ? [
            `Install @swapnil454/tracepilot (${FIREWALL_SDK_VERSION}) in ${primaryPackageJson?.path || "your backend"}`,
            `Mount createFirewallMiddleware({ projectId: "${project._id}" }) before routes`,
          ]
        : [
            "Deploy behind a reverse proxy / Cloudflare WAF or migrate frontend to Next.js Middleware for Edge WAF",
            "Use the Page Integrity tab right now to audit CSP, HSTS, and third-party script security headers",
          ];

  const aiReview = await runGeminiStackReview({
    projectName: project.repoName || project.repoFullName,
    detectedFrameworks,
    nonJsStacks,
    suitability,
    recommendedStrategy,
    packageSummaries,
    repoTreeSample: allPaths.slice(0, 80),
    targetFiles,
    alreadyConfigured,
    platforms: {
      frontend: project.configuration?.frontendPlatform,
      backend: project.configuration?.backendPlatform,
    },
  });

  const analysis = {
    suitability, // 'suitable' | 'partial' | 'unsuitable'
    canAutoPr: suitability === "suitable",
    alreadyConfigured,
    recommendedStrategy,
    baseBranch,
    baseSha,
    detectedFrameworks,
    nonJsStacks,
    stackSummary:
      aiReview?.stackSummary ||
      (detectedFrameworks.length > 0
        ? detectedFrameworks.join(" + ")
        : nonJsStacks.length > 0
          ? `${nonJsStacks.join(" / ")} Application`
          : "Static / Unknown Stack"),
    explanation: aiReview?.explanation || deterministicExplanation,
    recommendedSteps: aiReview?.recommendedSteps?.length ? aiReview.recommendedSteps : deterministicSteps,
    warnings: [...new Set([...warnings, ...(aiReview?.warnings || [])])],
    aiPowered: Boolean(aiReview?.aiPowered),
    targets: {
      packageJsonPath: primaryPackageJson?.path || null,
      targetFilePath: primaryTargetFile || null,
      expressEntryPath,
      nextTargetFile,
    },
    _internals: {
      owner,
      repo,
      baseBranch,
      baseSha,
      primaryPackageJson,
      nextTargetFile,
      nextExistingContent,
      nextExistingSha,
      expressEntryPath,
      expressEntryContent,
      expressEntrySha,
    },
  };

  stackAnalysisCache.set(cacheKey, analysis, 300_000);
  return analysis;
}

export async function executeFirewallSetupPr(project, githubToken) {
  const analysis = await analyzeFirewallRepository(project, githubToken, { force: true });

  if (analysis.alreadyConfigured) {
    return {
      alreadyConfigured: true,
      filePath: analysis.targets.targetFilePath,
      analysis: sanitizeAnalysisForClient(analysis),
    };
  }

  if (!analysis.canAutoPr) {
    const err = new Error(analysis.explanation);
    err.statusCode = 400;
    err.analysis = sanitizeAnalysisForClient(analysis);
    throw err;
  }

  const {
    owner,
    repo,
    baseBranch,
    baseSha,
    primaryPackageJson,
    nextTargetFile,
    nextExistingContent,
    nextExistingSha,
    expressEntryPath,
    expressEntryContent,
    expressEntrySha,
  } = analysis._internals;

  const projectId = project._id.toString();
  const filesToWrite = [];

  // 1. Prepare target middleware / server file FIRST (before creating any branch!)
  if (analysis.recommendedStrategy === "nextjs-middleware") {
    let nextContent;
    if (nextExistingContent) {
      const patched = injectFirewallIntoNextMiddleware(nextExistingContent, projectId);
      if (patched.alreadyPresent) {
        return {
          alreadyConfigured: true,
          filePath: nextTargetFile,
          analysis: sanitizeAnalysisForClient(analysis),
        };
      }
      if (patched.cannotAutoPatch) {
        const err = new Error(patched.reason);
        err.statusCode = 400;
        err.analysis = sanitizeAnalysisForClient(analysis);
        throw err;
      }
      nextContent = patched.content;
    } else {
      nextContent = `import { NextResponse } from "next/server";\nimport { withFirewall } from "@swapnil454/tracepilot/firewall";\n\nexport const middleware = withFirewall(\n  () => NextResponse.next(),\n  {\n    projectId: ${JSON.stringify(projectId)},\n    policyRefreshMs: 15000,\n    failOpen: true,\n  }\n);\n\nexport const config = {\n  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],\n};\n`;
    }
    filesToWrite.push({
      path: nextTargetFile,
      content: nextContent,
      sha: nextExistingSha || undefined,
      message: "feat(firewall): configure Deployra Edge Firewall & Rate Limiter middleware",
    });
  } else if (analysis.recommendedStrategy === "express-middleware") {
    const patched = injectFirewallIntoExpressEntry(expressEntryContent, projectId, primaryPackageJson);
    if (patched.alreadyPresent) {
      return {
        alreadyConfigured: true,
        filePath: expressEntryPath,
        analysis: sanitizeAnalysisForClient(analysis),
      };
    }
    if (patched.cannotAutoPatch) {
      const err = new Error(patched.reason);
      err.statusCode = 400;
      err.analysis = sanitizeAnalysisForClient(analysis);
      throw err;
    }
    filesToWrite.push({
      path: expressEntryPath,
      content: patched.content,
      sha: expressEntrySha || undefined,
      message: "feat(firewall): mount Deployra WAF & Rate Limiter middleware",
    });
  }

  // 2. Prepare package.json update
  if (primaryPackageJson) {
    const updatedPkg = {
      ...primaryPackageJson.json,
      dependencies: {
        ...(primaryPackageJson.json.dependencies || {}),
        "@swapnil454/tracepilot": FIREWALL_SDK_VERSION,
      },
    };
    const nextPkgRaw = JSON.stringify(updatedPkg, null, 2) + "\n";
    if (nextPkgRaw !== primaryPackageJson.raw) {
      filesToWrite.unshift({
        path: primaryPackageJson.path,
        content: nextPkgRaw,
        sha: primaryPackageJson.sha,
        message: "chore(firewall): add @swapnil454/tracepilot SDK dependency",
      });
    }
  }

  const gh = new GitHubService(githubToken);
  const branchName = `deployra/firewall-sdk-${Date.now().toString(36)}`;
  await gh.createBranch(owner, repo, branchName, baseSha);

  const modifiedPaths = [];
  for (const fileOp of filesToWrite) {
    // Signature: createOrUpdateFile(owner, repo, path, message, content, sha, branch)
    await gh.createOrUpdateFile(
      owner,
      repo,
      fileOp.path,
      fileOp.message,
      fileOp.content,
      fileOp.sha,
      branchName
    );
    modifiedPaths.push(fileOp.path);
  }

  const prBody = [
    `Integrates **Deployra Firewall** (\`@swapnil454/tracepilot/firewall\` \`${FIREWALL_SDK_VERSION}\`) for **${project.repoName}**.`,
    "",
    `### AI Stack Analysis`,
    `- **Detected Stack**: ${analysis.stackSummary}`,
    `- **Strategy**: ${analysis.recommendedStrategy === "nextjs-middleware" ? "Next.js Edge/Server Middleware" : "Express Request Middleware"}`,
    ...modifiedPaths.map((p) => `- **Modified**: \`${p}\``),
    "",
    "### Protection Enabled",
    "- Custom WAF rules (path, IP, country, user-agent, query, HTTP method)",
    "- Bounded sliding-window per-IP rate limiting",
    "- Attack Challenge Mode & System Mitigations",
    "- Fail-open 15s background policy sync with batched ClickHouse telemetry",
  ].join("\n");

  // Signature: createPullRequest(owner, repo, title, body, head, base)
  const pr = await gh.createPullRequest(
    owner,
    repo,
    "feat(firewall): configure Deployra WAF & Edge Rate Limiting",
    prBody,
    branchName,
    baseBranch
  );

  return {
    prUrl: pr.html_url,
    prNumber: pr.number,
    branchName,
    filePath: analysis.targets.targetFilePath,
    files: modifiedPaths,
    framework: analysis.recommendedStrategy === "nextjs-middleware" ? "nextjs" : "express",
    analysis: sanitizeAnalysisForClient(analysis),
  };
}

export function sanitizeAnalysisForClient(analysis) {
  if (!analysis) return null;
  const { _internals, ...publicFields } = analysis;
  return publicFields;
}

export async function verifyFirewallDeployment({
  project,
  githubToken,
  liveUrls,
  assertSafeHost,
  analyticsApiUrl,
  authHeader,
}) {
  let repoVerified = false;
  let dependencyInstalled = false;
  let filePath = null;
  let openPr = null;
  let analysis = null;

  // 1. GitHub repository verification (merged SDK + existing/open PR check)
  if (githubToken) {
    try {
      const fullAnalysis = await analyzeFirewallRepository(project, githubToken, { force: true });
      analysis = sanitizeAnalysisForClient(fullAnalysis);
      filePath = fullAnalysis.targets?.targetFilePath || null;
      const pkg = fullAnalysis._internals?.primaryPackageJson;
      dependencyInstalled = Boolean(pkg?.json?.dependencies?.["@swapnil454/tracepilot"]);
      repoVerified = Boolean(fullAnalysis.alreadyConfigured);

      if (!repoVerified) {
        const gh = new GitHubService(githubToken);
        const owner = fullAnalysis._internals?.owner;
        const repo = fullAnalysis._internals?.repo;
        if (owner && repo) {
          const pullsRes = await gh.api
            .get(`/repos/${owner}/${repo}/pulls?state=open&per_page=10`)
            .catch(() => null);
          const openFirewallPr = (pullsRes?.data || []).find(
            (p) =>
              String(p.head?.ref || "").startsWith("deployra/firewall-sdk-") ||
              String(p.title || "").toLowerCase().includes("firewall")
          );
          if (openFirewallPr) {
            openPr = {
              number: openFirewallPr.number,
              title: openFirewallPr.title,
              url: openFirewallPr.html_url,
            };
          }
        }
      }
    } catch {
      // Keep repoVerified false safely
    }
  }

  // 2. Live Deployment Header Probe (prioritizes backend URLs for Express, frontend URLs for Next.js)
  const rawList = Array.isArray(liveUrls)
    ? liveUrls
    : analysis?.recommendedStrategy === "express-middleware"
      ? [...(liveUrls?.backendUrls || []), ...(liveUrls?.frontendUrls || [])]
      : [...(liveUrls?.frontendUrls || []), ...(liveUrls?.backendUrls || [])];
  const uniqueUrls = [...new Set(rawList.filter(Boolean))].slice(0, 4);

  const probedUrls = await Promise.all(
    uniqueUrls.map(async (urlStr) => {
      try {
        const parsed = new URL(urlStr);
        await assertSafeHost(parsed);
        const t0 = Date.now();
        let res = await fetch(urlStr, {
          method: "HEAD",
          redirect: "follow",
          signal: AbortSignal.timeout(15000),
          headers: { "User-Agent": "DeployraFirewallVerifier/1.0" },
        }).catch(() => null);

        if (!res || res.status === 405 || res.status === 501 || !res.headers?.get("x-deployra-firewall")) {
          const getRes = await fetch(urlStr, {
            method: "GET",
            redirect: "follow",
            signal: AbortSignal.timeout(15000),
            headers: { "User-Agent": "DeployraFirewallVerifier/1.0" },
          }).catch(() => null);
          if (getRes) {
            if (getRes.body) await getRes.body.cancel().catch(() => {});
            res = getRes;
          }
        }

        const fwHeader = res?.headers?.get("x-deployra-firewall") || null;
        return {
          url: urlStr,
          status: res?.status || 0,
          latencyMs: Date.now() - t0,
          firewallHeader: fwHeader,
          verified: Boolean(fwHeader),
        };
      } catch (err) {
        return {
          url: urlStr,
          status: 0,
          latencyMs: 0,
          firewallHeader: null,
          verified: false,
          error: err?.message || "Unreachable",
        };
      }
    })
  );

  const firstHit = probedUrls.find((p) => p.verified);
  const runtimeVerified = Boolean(firstHit);
  const detectedRuntimeUrl = firstHit?.url || null;

  // 3. ClickHouse Telemetry Ingestion Check
  let telemetryVerified = false;
  let telemetrySource = "unavailable";
  let telemetryTotals = { allow: 0, deny: 0, challenge: 0, log: 0, rate_limit: 0 };
  let totalEvents = 0;

  if (analyticsApiUrl) {
    try {
      const target = `${analyticsApiUrl.replace(/\/+$/, "")}/firewall/bundle?projectId=${encodeURIComponent(
        project._id.toString()
      )}&window=24h&action=all&refresh=1`;
      const res = await fetch(target, {
        signal: AbortSignal.timeout(5000),
        headers: authHeader ? { Authorization: authHeader } : {},
      });
      if (res.ok) {
        const bundle = await res.json();
        telemetrySource = bundle?.source || "unavailable";
        if (bundle?.totalsByAction) telemetryTotals = bundle.totalsByAction;
        totalEvents =
          Number(telemetryTotals.allow || 0) +
          Number(telemetryTotals.deny || 0) +
          Number(telemetryTotals.challenge || 0) +
          Number(telemetryTotals.log || 0) +
          Number(telemetryTotals.rate_limit || 0);
        telemetryVerified = telemetrySource === "firewall_events" && totalEvents > 0;
      }
    } catch {
      // Non-fatal
    }
  }

  let overallStatus = "not_configured";
  let summary = "Firewall SDK has not been detected in the repository yet.";
  let nextStep = "Click Open Setup PR in GitHub (or install @swapnil454/tracepilot@^0.2.18) and redeploy.";

  if (analysis && !analysis.canAutoPr && !repoVerified) {
    overallStatus = "unsuitable";
    summary = analysis.explanation;
    nextStep = analysis.recommendedSteps?.[0] || "Review stack suitability above.";
  } else if (repoVerified && runtimeVerified && telemetryVerified) {
    overallStatus = "verified";
    summary = `Firewall middleware is live on ${detectedRuntimeUrl} and streaming telemetry (${totalEvents.toLocaleString()} events in 24h).`;
    nextStep = "Everything is verified. Configure custom WAF rules, bot policies, or rate limits anytime.";
  } else if (repoVerified && telemetryVerified) {
    overallStatus = "verified";
    summary = `Firewall SDK is active in ${filePath || "your repository"} and streaming live ClickHouse telemetry (${totalEvents.toLocaleString()} events in 24h).`;
    nextStep = "Telemetry confirmed live enforcement. Your rules & rate limits are actively protecting requests.";
  } else if (repoVerified && runtimeVerified) {
    overallStatus = "active_awaiting_telemetry";
    summary = `Middleware is live on ${detectedRuntimeUrl} (x-deployra-firewall: active). Waiting for first ClickHouse firewall_events batch.`;
    nextStep = "Send 1-2 requests to your live app (e.g. login or API call), wait 3 seconds, then click Re-verify.";
  } else if (repoVerified) {
    overallStatus = "pending_deploy";
    summary = `SDK code is present in ${filePath || "your repository"}, but live deployment URLs did not return the x-deployra-firewall header yet.`;
    nextStep = "Confirm your latest commit finished deploying and @swapnil454/tracepilot@^0.2.18 is published & installed in your build.";
  } else if (openPr) {
    overallStatus = "pending_merge";
    summary = `Pull Request #${openPr.number} ("${openPr.title}") is open on GitHub and waiting to be merged.`;
    nextStep = "Merge the open Firewall Setup PR on GitHub, wait for deployment to complete, and click Verify Setup again.";
  }

  return {
    overallStatus,
    summary,
    nextStep,
    checkedAt: new Date().toISOString(),
    checks: {
      repository: {
        verified: repoVerified,
        dependencyInstalled,
        filePath,
        openPr,
        stackSummary: analysis?.stackSummary || null,
      },
      runtime: {
        verified: runtimeVerified,
        detectedUrl: detectedRuntimeUrl,
        probedUrls,
      },
      telemetry: {
        verified: telemetryVerified,
        source: telemetrySource,
        totalEvents24h: totalEvents,
        totalsByAction: telemetryTotals,
      },
    },
    analysis,
  };
}
