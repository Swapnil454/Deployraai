import { GoogleGenerativeAI } from "@google/generative-ai";
import { trackAiUsage } from "../../utils/aiTracker.js";

const IGNORED_TREE_SEGMENTS = [
  "node_modules/",
  ".git/",
  ".next/",
  "dist/",
  "build/",
  ".venv/",
  "venv/",
  "__pycache__/",
  "vendor/",
  "target/",
  ".turbo/",
  ".vercel/",
];

const FRAMEWORK_LABELS = {
  next: "Next.js",
  react: "React SPA",
  vue: "Vue SPA",
  nuxt: "Nuxt",
  svelte: "Svelte",
  sveltekit: "SvelteKit",
  astro: "Astro",
  remix: "Remix",
  angular: "Angular",
  express: "Express (Node.js)",
  fastify: "Fastify (Node.js)",
  nestjs: "NestJS (TypeScript)",
  koa: "Koa (Node.js)",
  hapi: "Hapi (Node.js)",
  hono: "Hono (Node.js/Edge)",
  node: "Node.js",
  fastapi: "FastAPI (Python)",
  flask: "Flask (Python)",
  django: "Django (Python)",
  python: "Python",
  gin: "Gin (Go)",
  fiber: "Fiber (Go)",
  echo: "Echo (Go)",
  chi: "Chi (Go)",
  go: "Go",
  "static-html": "Static HTML/JS",
};

const NODE_FAMILY = new Set([
  "next",
  "react",
  "vue",
  "nuxt",
  "svelte",
  "sveltekit",
  "astro",
  "remix",
  "angular",
  "express",
  "fastify",
  "nestjs",
  "koa",
  "hapi",
  "hono",
  "node",
]);

const FRONTEND_FRAMEWORKS = new Set([
  "react",
  "vue",
  "svelte",
  "astro",
  "angular",
  "static-html",
]);

const FULLSTACK_FRAMEWORKS = new Set(["next", "nuxt", "sveltekit", "remix"]);

function normalizeRoot(dir) {
  if (!dir || dir === "/" || dir === ".") return ".";
  return String(dir).replace(/^\/+|\/+$/g, "");
}

function joinRoot(root, relPath) {
  return root === "." ? relPath : `${root}/${relPath}`;
}

function stripRoot(root, fullPath) {
  if (root === ".") return fullPath;
  const prefix = `${root}/`;
  return fullPath.startsWith(prefix) ? fullPath.slice(prefix.length) : fullPath;
}

function getCleanTree(rawTree) {
  if (!Array.isArray(rawTree)) return [];
  return rawTree.filter((p) => !IGNORED_TREE_SEGMENTS.some((seg) => p.includes(seg)));
}

function extractEntryFromScript(scriptStr) {
  if (!scriptStr || typeof scriptStr !== "string") return null;
  const match = scriptStr.match(/(?:node|nodemon|tsx|ts-node|bun)\s+([a-zA-Z0-9_./-]+\.(?:[cm]?[jt]s))/);
  return match ? match[1].replace(/^\.\//, "") : null;
}

function findMatchingTreeFile(treeSet, root, candidates) {
  for (const rel of candidates) {
    if (!rel) continue;
    const cleanRel = String(rel).replace(/^\.\//, "");
    const candidatePath = joinRoot(root, cleanRel);
    if (treeSet.has(candidatePath)) return candidatePath;
  }
  return null;
}

function parseSemverMajor(versionRange) {
  if (!versionRange || typeof versionRange !== "string") return null;
  const match = versionRange.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

async function analyzeRootDirectory(github, repoOwner, repoName, branch, root, cleanTree, treeSet) {
  const getPath = (p) => joinRoot(root, p);
  const rootFiles = cleanTree.filter((p) => root === "." ? !p.includes("/") || p.startsWith("src/") || p.startsWith("app/") || p.startsWith("pages/") || p.startsWith("cmd/") || p.startsWith("bin/") : p.startsWith(`${root}/`));

  const [pkgFile, reqFile, pyprojectFile, pipfile, goModFile] = await Promise.all([
    treeSet.has(getPath("package.json")) || root === "."
      ? github.getFileContent(repoOwner, repoName, getPath("package.json"), branch).catch(() => null)
      : Promise.resolve(null),
    treeSet.has(getPath("requirements.txt"))
      ? github.getFileContent(repoOwner, repoName, getPath("requirements.txt"), branch).catch(() => null)
      : Promise.resolve(null),
    treeSet.has(getPath("pyproject.toml"))
      ? github.getFileContent(repoOwner, repoName, getPath("pyproject.toml"), branch).catch(() => null)
      : Promise.resolve(null),
    treeSet.has(getPath("Pipfile"))
      ? github.getFileContent(repoOwner, repoName, getPath("Pipfile"), branch).catch(() => null)
      : Promise.resolve(null),
    treeSet.has(getPath("go.mod"))
      ? github.getFileContent(repoOwner, repoName, getPath("go.mod"), branch).catch(() => null)
      : Promise.resolve(null),
  ]);

  // 1. Python service
  if (reqFile || pyprojectFile || pipfile) {
    const depText = [reqFile?.content, pyprojectFile?.content, pipfile?.content]
      .filter(Boolean)
      .join("\n")
      .toLowerCase();

    const hasManagePy = treeSet.has(getPath("manage.py"));
    let framework = "python";
    if (depText.includes("fastapi")) framework = "fastapi";
    else if (depText.includes("flask")) framework = "flask";
    else if (depText.includes("django") || hasManagePy) framework = "django";

    const pyTreeEntries = cleanTree.filter(
      (p) => (root === "." || p.startsWith(`${root}/`)) && p.endsWith(".py")
    );
    const entryFile =
      findMatchingTreeFile(treeSet, root, [
        "main.py",
        "app.py",
        "server.py",
        "run.py",
        "src/main.py",
        "src/app.py",
        "app/main.py",
        "wsgi.py",
        "asgi.py",
        "manage.py",
      ]) ||
      pyTreeEntries.find((p) => !p.includes("test")) ||
      null;

    return {
      role: "backend",
      runtime: "python",
      language: "python",
      framework,
      frameworkLabel: FRAMEWORK_LABELS[framework] || "Python",
      targetRoot: root,
      entryFile,
      action: `Initialize OpenTelemetry & instrument ${FRAMEWORK_LABELS[framework] || "Python"} in ${entryFile || getPath("main.py")}`,
      evidence: [
        reqFile ? getPath("requirements.txt") : pyprojectFile ? getPath("pyproject.toml") : getPath("Pipfile"),
        ...(entryFile ? [entryFile] : []),
      ],
      manifests: { reqFile, pyprojectFile, pipfile },
    };
  }

  // 2. Go service
  if (goModFile) {
    const goModLower = (goModFile.content || "").toLowerCase();
    let framework = "go";
    if (goModLower.includes("github.com/gin-gonic/gin")) framework = "gin";
    else if (goModLower.includes("github.com/gofiber/fiber")) framework = "fiber";
    else if (goModLower.includes("github.com/labstack/echo")) framework = "echo";
    else if (goModLower.includes("github.com/go-chi/chi")) framework = "chi";

    const goFiles = cleanTree.filter(
      (p) => (root === "." || p.startsWith(`${root}/`)) && p.endsWith("main.go")
    );
    const entryFile =
      findMatchingTreeFile(treeSet, root, [
        "main.go",
        "cmd/main.go",
        "cmd/server/main.go",
        "cmd/api/main.go",
        "server.go",
      ]) ||
      goFiles[0] ||
      null;

    return {
      role: "backend",
      runtime: "go",
      language: "go",
      framework,
      frameworkLabel: FRAMEWORK_LABELS[framework] || "Go",
      targetRoot: root,
      entryFile,
      action: `Initialize OpenTelemetry OTLP tracer in ${entryFile || getPath("main.go")}`,
      evidence: [getPath("go.mod"), ...(entryFile ? [entryFile] : [])],
      manifests: { goModFile },
    };
  }

  // 3. Node.js / TypeScript / Frontend JS frameworks
  if (pkgFile) {
    let pkgJson = null;
    try {
      pkgJson = JSON.parse(pkgFile.content);
    } catch {
      pkgJson = null;
    }

    const deps = pkgJson ? { ...(pkgJson.dependencies || {}), ...(pkgJson.devDependencies || {}) } : {};
    const hasNext = Boolean(deps.next);
    const hasNuxt = Boolean(deps.nuxt || deps.nuxt3);
    const hasRemix = Boolean(deps["@remix-run/react"] || deps["@remix-run/node"] || deps["@react-router/node"]);
    const hasSvelteKit = Boolean(deps["@sveltejs/kit"]);
    const hasNest = Boolean(deps["@nestjs/core"]);
    const hasExpress = Boolean(deps.express);
    const hasFastify = Boolean(deps.fastify);
    const hasKoa = Boolean(deps.koa);
    const hasHapi = Boolean(deps["@hapi/hapi"]);
    const hasHono = Boolean(deps.hono);

    const hasBackendNode =
      hasNest || hasExpress || hasFastify || hasKoa || hasHapi || hasHono;

    const hasViteConfig = ["vite.config.ts", "vite.config.js", "vite.config.mjs", "vite.config.mts"].some((f) =>
      treeSet.has(getPath(f))
    );
    const isReactSpa =
      Boolean(deps.react || deps["react-dom"]) &&
      !hasNext &&
      !hasRemix &&
      !hasBackendNode;
    const isVueSpa = Boolean(deps.vue) && !hasNuxt && !hasBackendNode;
    const isSvelteSpa = Boolean(deps.svelte) && !hasSvelteKit && !hasBackendNode;
    const isAstro = Boolean(deps.astro);
    const isAngular = Boolean(deps["@angular/core"]);

    let framework = "node";
    if (hasNext) framework = "next";
    else if (hasNuxt) framework = "nuxt";
    else if (hasRemix) framework = "remix";
    else if (hasSvelteKit) framework = "sveltekit";
    else if (hasNest) framework = "nestjs";
    else if (hasExpress) framework = "express";
    else if (hasFastify) framework = "fastify";
    else if (hasHono) framework = "hono";
    else if (hasKoa) framework = "koa";
    else if (hasHapi) framework = "hapi";
    else if (isReactSpa) framework = "react";
    else if (isVueSpa) framework = "vue";
    else if (isSvelteSpa) framework = "svelte";
    else if (isAstro) framework = "astro";
    else if (isAngular) framework = "angular";

    const role = FRONTEND_FRAMEWORKS.has(framework)
      ? "frontend"
      : FULLSTACK_FRAMEWORKS.has(framework)
        ? "fullstack"
        : "backend";

    const runtime = role === "frontend" ? "browser" : "node";
    const isESM = pkgJson?.type === "module";
    const nextMajor = hasNext ? parseSemverMajor(deps.next) : null;

    let entryFile = null;
    if (framework === "next") {
      entryFile =
        findMatchingTreeFile(treeSet, root, [
          "src/instrumentation.ts",
          "src/instrumentation.js",
          "instrumentation.ts",
          "instrumentation.js",
          "src/app/layout.tsx",
          "src/app/layout.jsx",
          "app/layout.tsx",
          "app/layout.jsx",
          "src/pages/_app.tsx",
          "pages/_app.tsx",
          "pages/_app.js",
        ]) || null;
    } else if (role === "frontend") {
      entryFile = findMatchingTreeFile(treeSet, root, [
        "src/main.tsx",
        "src/main.ts",
        "src/main.jsx",
        "src/main.js",
        "src/index.tsx",
        "src/index.ts",
        "src/index.jsx",
        "src/index.js",
        "index.html",
        "public/index.html",
      ]);

      // Parse Vite / static index.html <script type="module" src="..."> if standard path wasn't found
      if ((!entryFile || entryFile.endsWith("index.html")) && treeSet.has(getPath("index.html"))) {
        const htmlFile = await github.getFileContent(repoOwner, repoName, getPath("index.html"), branch).catch(() => null);
        const scriptSrc = htmlFile?.content?.match(/<script[^>]+src=["']([^"']+)["']/i)?.[1];
        if (scriptSrc) {
          const cleanSrc = scriptSrc.replace(/^\//, "");
          if (treeSet.has(getPath(cleanSrc))) {
            entryFile = getPath(cleanSrc);
          }
        }
      }
    } else {
      const startScriptEntry = extractEntryFromScript(pkgJson?.scripts?.start || pkgJson?.scripts?.dev);
      entryFile = findMatchingTreeFile(treeSet, root, [
        startScriptEntry,
        pkgJson?.main,
        pkgJson?.module,
        "src/main.ts",
        "src/index.ts",
        "src/server.ts",
        "src/app.ts",
        "main.ts",
        "index.ts",
        "server.ts",
        "app.ts",
        "src/index.js",
        "src/server.js",
        "src/app.js",
        "index.js",
        "server.js",
        "app.js",
        "bin/www",
      ]);
    }

    const actionMap = {
      next: `Create instrumentation.ts${nextMajor && nextMajor < 15 ? " & update next.config" : ""} for server tracing`,
      react: `Wrap root component with TracePilotProvider in ${entryFile || getPath("src/main.tsx")}`,
      vue: `Inject browser RUM & OTLP trace instrumentation in ${entryFile || getPath("src/main.js")}`,
      svelte: `Inject browser RUM & OTLP trace instrumentation in ${entryFile || getPath("src/main.ts")}`,
      nuxt: `Create Nitro/browser observability plugin for Nuxt`,
      sveltekit: `Inject SvelteKit hooks.server & browser RUM telemetry`,
      remix: `Inject Remix entry.server & browser RUM telemetry`,
      astro: `Inject browser RUM & OTLP trace snippet in Astro layout`,
      angular: `Inject browser RUM & OTLP telemetry in ${entryFile || getPath("src/main.ts")}`,
      nestjs: `Prepend TracePilot OTel tracer in ${entryFile || getPath("src/main.ts")}`,
      express: `Prepend TracePilot SDK & Express middleware in ${entryFile || getPath("index.js")}`,
      fastify: `Prepend TracePilot OTel tracer in ${entryFile || getPath("server.js")}`,
      koa: `Prepend TracePilot OTel tracer in ${entryFile || getPath("index.js")}`,
      hapi: `Prepend TracePilot OTel tracer in ${entryFile || getPath("index.js")}`,
      hono: `Prepend TracePilot OTel tracer in ${entryFile || getPath("src/index.ts")}`,
      node: `Prepend TracePilot OTel tracer in ${entryFile || getPath("index.js")}`,
    };

    return {
      role,
      runtime,
      language: framework,
      framework,
      frameworkLabel:
        framework === "react" && hasViteConfig
          ? "React SPA (Vite)"
          : FRAMEWORK_LABELS[framework] || framework,
      targetRoot: root,
      entryFile,
      isESM,
      nextMajor,
      hasSrcDir: rootFiles.some((p) => stripRoot(root, p).startsWith("src/")),
      action: actionMap[framework] || `Configure observability in ${entryFile || getPath("package.json")}`,
      evidence: [
        getPath("package.json"),
        ...(entryFile ? [entryFile] : []),
      ],
      manifests: { pkgFile, pkgJson },
    };
  }

  // 4. Static HTML/JS fallback
  if (treeSet.has(getPath("index.html"))) {
    const htmlPath = getPath("index.html");
    return {
      role: "frontend",
      runtime: "browser",
      language: "static-html",
      framework: "static-html",
      frameworkLabel: "Static HTML/JS",
      targetRoot: root,
      entryFile: htmlPath,
      action: `Inject browser RUM & error capture script in ${htmlPath}`,
      evidence: [htmlPath],
      manifests: {},
    };
  }

  return null;
}

async function refineDetectionWithAI({ services, cleanTree, project, userId }) {
  if (!process.env.GEMINI_API_KEY) return null;

  try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    const relevantPaths = cleanTree.slice(0, 120);
    const serviceSummaries = services.map((s) => ({
      role: s.role,
      framework: s.framework,
      runtime: s.runtime,
      targetRoot: s.targetRoot,
      entryFile: s.entryFile,
      pkgDependencies: s.manifests?.pkgJson
        ? Object.keys({
            ...(s.manifests.pkgJson.dependencies || {}),
            ...(s.manifests.pkgJson.devDependencies || {}),
          }).slice(0, 40)
        : undefined,
      pkgMain: s.manifests?.pkgJson?.main,
      pkgScripts: s.manifests?.pkgJson?.scripts,
      reqSnippet: s.manifests?.reqFile?.content?.slice(0, 500),
      goModSnippet: s.manifests?.goModFile?.content?.slice(0, 500),
    }));

    const prompt = `You are a senior DevOps and APM architecture analyzer.
Verify and refine the detected runtime/framework and exact entry file(s) for this repository.

Project Configuration Hint:
- frontendPlatform: ${project.configuration?.frontendPlatform || "unknown"}
- backendPlatform: ${project.configuration?.backendPlatform || "unknown"}
- frontendRoot: ${project.configuration?.frontendRoot || "."}
- backendRoot: ${project.configuration?.backendRoot || "."}

Static Scan Findings:
${JSON.stringify(serviceSummaries, null, 2)}

Repository File Paths (subset of real paths):
${JSON.stringify(relevantPaths)}

Rules:
- Only reference entryFile paths that ACTUALLY appear in "Repository File Paths".
- Allowed frameworks: next, react, vue, nuxt, svelte, sveltekit, astro, remix, angular, express, fastify, nestjs, koa, hapi, hono, node, fastapi, flask, django, python, gin, fiber, echo, chi, go, static-html.
- Distinguish clearly between browser SPAs (react, vue, svelte, astro, angular, static-html) and Node backends (express, fastify, nestjs, node). A Vite/React frontend with no server framework is "react", NEVER "node".

Respond with raw JSON only:
{
  "framework": "<primary framework id>",
  "frameworkLabel": "<human label>",
  "role": "frontend|backend|fullstack",
  "entryFile": "<verified path from repo or null>",
  "targetRoot": "<root dir like . or server or client>",
  "reason": "<1 crisp sentence explaining framework & entry point evidence>",
  "confidence": "high|medium|low"
}`;

    const result = await model.generateContent(prompt);
    if (userId) {
      trackAiUsage(userId, project._id, "analytics_insight").catch(() => {});
    }

    const raw = result.response.text().trim();
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;

    const parsed = JSON.parse(match[0]);
    if (!parsed || !parsed.framework || !FRAMEWORK_LABELS[parsed.framework]) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Universal repository framework, runtime, monorepo service, and entry-point detector.
 * Shared by analyzeProjectForObservability and autoInjectObservability so analysis preview
 * and generated PR code stay 100% consistent.
 */
export async function detectObservabilityTargets(
  github,
  project,
  repoOwner,
  repoName,
  branch,
  options = {}
) {
  const { useAiRefinement = true, userId = null } = options;

  const branchSha = await github.getBranchSha(repoOwner, repoName, branch).catch(() => branch);
  const rawTree = await github.getRepoTree(repoOwner, repoName, branchSha);
  const cleanTree = getCleanTree(rawTree);
  const treeSet = new Set(cleanTree);

  const backendDisabled =
    project.configuration?.backendPlatform === "none" && !project.analysis?.backend?.present;
  const frontendDisabled =
    project.configuration?.frontendPlatform === "none" && !project.analysis?.frontend?.present;

  // Discover all candidate service roots from project config + manifest locations in tree
  const manifestRoots = [];
  for (const filePath of cleanTree) {
    if (
      filePath === "package.json" ||
      filePath.endsWith("/package.json") ||
      filePath === "requirements.txt" ||
      filePath.endsWith("/requirements.txt") ||
      filePath === "pyproject.toml" ||
      filePath.endsWith("/pyproject.toml") ||
      filePath === "Pipfile" ||
      filePath.endsWith("/Pipfile") ||
      filePath === "go.mod" ||
      filePath.endsWith("/go.mod")
    ) {
      const dir = filePath.includes("/") ? filePath.slice(0, filePath.lastIndexOf("/")) : ".";
      manifestRoots.push(dir);
    }
  }

  const prioritizedRoots = [
    !backendDisabled ? (project.analysis?.backend?.path || project.configuration?.backendRoot) : null,
    !frontendDisabled ? (project.analysis?.frontend?.path || project.configuration?.frontendRoot) : null,
    ".",
    ...manifestRoots,
  ]
    .filter(Boolean)
    .map(normalizeRoot);

  // Deduplicate and cap at 8 service roots ordered by depth cleanly
  const uniqueRoots = [...new Set(prioritizedRoots)].slice(0, 8);

  const detectedRaw = await Promise.all(
    uniqueRoots.map((root) =>
      analyzeRootDirectory(github, repoOwner, repoName, branch, root, cleanTree, treeSet)
    )
  );
  const services = detectedRaw.filter(Boolean);

  if (services.length === 0) {
    return {
      language: "unknown",
      framework: "unknown",
      frameworkLabel: "Unknown",
      role: "unknown",
      action: "Manual installation required",
      isFrontendOnly: false,
      isFullstackMonorepo: false,
      targetRoot: ".",
      entryFile: null,
      services: [],
      cleanTree,
      getPath: (p) => p,
      detectionSource: "static",
      reason: "Could not locate package.json, requirements.txt, pyproject.toml, Pipfile, go.mod, or index.html.",
    };
  }

  // Pick primary target honoring project deployment configuration
  let primary = services[0];
  if (backendDisabled && !frontendDisabled) {
    primary = services.find((s) => s.role === "frontend") || services.find((s) => s.role === "fullstack") || services[0];
  } else if (frontendDisabled && !backendDisabled) {
    primary = services.find((s) => s.role === "backend") || services.find((s) => s.role === "fullstack") || services[0];
  } else {
    // Fullstack or unspecified: prefer backend first, then fullstack, then frontend
    primary =
      services.find((s) => s.role === "backend") ||
      services.find((s) => s.role === "fullstack") ||
      services[0];
  }

  const hasFrontendSvc = services.some((s) => s.role === "frontend");
  const hasBackendSvc = services.some((s) => s.role === "backend");
  const isFullstackMonorepo = hasFrontendSvc && hasBackendSvc && !backendDisabled && !frontendDisabled;

  // Run AI refinement when missing entry point, generic fallback, multi-service ambiguity, or analysis call
  const needsAi =
    useAiRefinement &&
    (services.length > 1 ||
      !primary.entryFile ||
      ["node", "python", "go"].includes(primary.framework) ||
      useAiRefinement === "always");

  let aiRefined = null;
  if (needsAi) {
    aiRefined = await refineDetectionWithAI({ services, cleanTree, project, userId });
    if (aiRefined) {
      // Only accept AI entryFile if it exists in the actual repo tree
      const verifiedAiEntry =
        aiRefined.entryFile && treeSet.has(aiRefined.entryFile) ? aiRefined.entryFile : null;
      const aiRoot = normalizeRoot(aiRefined.targetRoot || primary.targetRoot);
      const matchingService = services.find((s) => s.targetRoot === aiRoot) || primary;

      // Apply AI refinement to primary if consistent with project config constraints
      if (!(backendDisabled && aiRefined.role === "backend")) {
        matchingService.framework = aiRefined.framework;
        matchingService.frameworkLabel = aiRefined.frameworkLabel || FRAMEWORK_LABELS[aiRefined.framework] || aiRefined.framework;
        matchingService.role = aiRefined.role || matchingService.role;
        if (verifiedAiEntry) {
          matchingService.entryFile = verifiedAiEntry;
        }
        primary = matchingService;
      }
    }
  }

  const isFrontendOnly =
    primary.role === "frontend" ||
    (backendDisabled && services.every((s) => s.role === "frontend"));

  const language =
    primary.language ||
    (NODE_FAMILY.has(primary.framework) ? primary.framework : primary.runtime);

  const action = isFullstackMonorepo
    ? `Instrument Backend (${primary.frameworkLabel}) & Frontend SPA across monorepo`
    : primary.action;

  const reason =
    aiRefined?.reason ||
    `Detected ${primary.frameworkLabel} via ${primary.evidence.join(", ")}.`;

  return {
    language,
    framework: primary.framework,
    frameworkLabel: primary.frameworkLabel,
    role: isFullstackMonorepo ? "fullstack" : primary.role,
    runtime: primary.runtime,
    action,
    reason,
    confidence: aiRefined?.confidence || (primary.entryFile ? "high" : "medium"),
    detectionSource: aiRefined ? "ai+static" : "static",
    isFrontendOnly,
    isFullstackMonorepo,
    targetRoot: primary.targetRoot,
    entryFile: primary.entryFile,
    getPath: (p) => joinRoot(primary.targetRoot, p),
    pkgFile: primary.manifests?.pkgFile || null,
    pkgJson: primary.manifests?.pkgJson || null,
    reqFile: primary.manifests?.reqFile || null,
    pyprojectFile: primary.manifests?.pyprojectFile || null,
    goModFile: primary.manifests?.goModFile || null,
    services: services.map((s) => ({
      role: s.role,
      runtime: s.runtime,
      framework: s.framework,
      frameworkLabel: s.frameworkLabel,
      targetRoot: s.targetRoot,
      entryFile: s.entryFile,
      action: s.action,
      evidence: s.evidence,
      manifests: s.manifests,
      isESM: s.isESM,
      nextMajor: s.nextMajor,
      hasSrcDir: s.hasSrcDir,
    })),
    cleanTree,
  };
}
