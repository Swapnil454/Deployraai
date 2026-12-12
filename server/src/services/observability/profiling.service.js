import crypto from "crypto";
import axios from "axios";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { detectObservabilityTargets } from "./repoDetector.service.js";
import Deployment from "../../models/Deployment.js";
import { syncProjectToPostgres } from "../../utils/postgresSync.js";
import { generateProjectToken } from "../../controllers/project.controller.js";
import { trackAiUsage } from "../../utils/aiTracker.js";

const FRONTEND_FRAMEWORKS = new Set(["react", "vue", "svelte", "astro", "angular", "static-html"]);
const NODE_BACKEND_FRAMEWORKS = new Set(["express", "fastify", "nestjs", "koa", "hapi", "hono", "node"]);
const PYTHON_FRAMEWORKS = new Set(["python", "fastapi", "flask", "django"]);
const GO_FRAMEWORKS = new Set(["go", "gin", "fiber", "echo", "chi"]);

function extractCodeBlock(text) {
  const blockMatch = text.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/);
  return blockMatch
    ? blockMatch[1].trim()
    : text.replace(/^```.*\n/, "").replace(/```$/, "").trim();
}

function joinRoot(root, relPath) {
  return !root || root === "." ? relPath : `${root}/${relPath}`;
}

function stripRoot(root, fullPath) {
  if (!root || root === ".") return fullPath;
  const prefix = `${root}/`;
  return fullPath.startsWith(prefix) ? fullPath.slice(prefix.length) : fullPath;
}

export async function detectProfilingTarget({ github, project, repoOwner, repoName, branch, userId, useAiRefinement = true }) {
  const detected = await detectObservabilityTargets(github, project, repoOwner, repoName, branch, {
    useAiRefinement,
    userId,
  });

  // Check Java fallback if standard stack detection returned unknown
  if (detected.language === "unknown" && Array.isArray(detected.cleanTree)) {
    const javaManifest = detected.cleanTree.find(
      (p) => p === "pom.xml" || p.endsWith("/pom.xml") || p === "build.gradle" || p.endsWith("/build.gradle")
    );
    if (javaManifest) {
      const targetRoot = javaManifest.includes("/") ? javaManifest.slice(0, javaManifest.lastIndexOf("/")) : ".";
      const entryFile = detected.cleanTree.find((p) => p.endsWith("Application.java") || p.endsWith("Main.java")) || null;
      return {
        ...detected,
        language: "java",
        framework: "java",
        frameworkLabel: "Java (JFR)",
        runtime: "java",
        role: "backend",
        profilingMode: "jfr",
        isFrontendOnly: false,
        targetRoot,
        entryFile,
        action: "Attach Java Flight Recorder (JFR) sampler",
        reason: `Detected Java project via ${javaManifest}. Continuous profiling uses JFR + HTTP uploader.`,
      };
    }
  }

  const isFrontendOnly = detected.isFrontendOnly || FRONTEND_FRAMEWORKS.has(detected.framework);
  const profilingMode = isFrontendOnly
    ? "browser-js"
    : PYTHON_FRAMEWORKS.has(detected.framework)
      ? "python-json"
      : detected.framework === "java"
        ? "jfr"
        : "pprof";

  const actionMap = {
    "browser-js": `Create browser performance & JS Self-Profiling collector and wire into ${detected.entryFile || "frontend entry"}`,
    "python-json": `Add yappi CPU & tracemalloc memory sampler to ${detected.entryFile || "Python entry"}`,
    jfr: `Configure JFR periodic profiler upload for ${detected.entryFile || "Java service"}`,
    pprof:
      detected.framework === "next"
        ? "Configure Node.js runtime CPU & Heap pprof sampler in instrumentation"
        : GO_FRAMEWORKS.has(detected.framework)
          ? `Add runtime/pprof CPU & Heap goroutine in ${detected.entryFile || "main.go"}`
          : `Install @datadog/pprof & capture CPU/Heap profiles in ${detected.entryFile || "server entry"}`,
  };

  const reason = isFrontendOnly
    ? `Detected ${detected.frameworkLabel} (Browser SPA). Note: Server-side @datadog/pprof cannot run in a browser, so DeployAI uses browser-safe W3C JS Self-Profiling, LongTask & JS Heap collectors instead.`
    : detected.reason;

  return {
    ...detected,
    profilingMode,
    action: actionMap[profilingMode] || detected.action,
    reason,
  };
}

export async function generateProfilingPr({ project, user, github, repoOwner, repoName }) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("AI Provider not configured. Please add GEMINI_API_KEY.");
  }

  const defaultBranch = await github.getDefaultBranch(repoOwner, repoName);
  const defaultSha = await github.getBranchSha(repoOwner, repoName, defaultBranch);

  const detected = await detectProfilingTarget({
    github,
    project,
    repoOwner,
    repoName,
    branch: defaultBranch,
    userId: user._id,
    useAiRefinement: true,
  });

  if (detected.language === "unknown") {
    throw new Error("Could not detect project stack for profiling. Supported: Node.js, React/Browser SPA, Python, Go, Java.");
  }

  const apiBase = (
    process.env.API_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    "https://deployraai.onrender.com"
  ).replace(/\/+$/, "");
  const profileEndpoint = `${apiBase}/api/observability/profiles/v1/profiles`;
  const projectId = project._id.toString();

  const timestamp = Date.now();
  const newBranchName = `deployai/profiling-inject-${timestamp}`;
  await github.createBranch(repoOwner, repoName, newBranchName, defaultSha);

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

  const treeEntries = [];
  const modifiedFiles = [];

  async function addBlob(filePath, content) {
    const res = await github.api.post(`/repos/${repoOwner}/${repoName}/git/blobs`, {
      content,
      encoding: "utf-8",
    });
    treeEntries.push({ path: filePath, mode: "100644", type: "blob", sha: res.data.sha });
    modifiedFiles.push(filePath);
  }

  // Pick services to instrument: if fullstack monorepo, prioritize backend (and frontend browser profiler cleanly!)
  const targetServices = [];
  if (detected.isFullstackMonorepo) {
    const backendSvc = detected.services.find((s) => s.role === "backend");
    const frontendSvc = detected.services.find((s) => s.role === "frontend");
    if (backendSvc) targetServices.push(backendSvc);
    if (frontendSvc) targetServices.push(frontendSvc);
  } else {
    const primarySvc =
      detected.services.find((s) => s.targetRoot === detected.targetRoot && s.framework === detected.framework) ||
      detected.services[0];
    if (primarySvc) targetServices.push(primarySvc);
  }

  for (const svc of targetServices) {
    const fw = svc.framework || detected.framework;
    const getPath = (p) => joinRoot(svc.targetRoot, p);
    const serviceName =
      svc.targetRoot && svc.targetRoot !== "."
        ? `${project.repoName}-${svc.targetRoot.split("/").pop()}`
        : project.repoName;

    // CASE A: Frontend Browser SPA (NEVER inject @datadog/pprof!)
    if (FRONTEND_FRAMEWORKS.has(fw)) {
      const isTs = Boolean(svc.entryFile?.endsWith(".ts") || svc.entryFile?.endsWith(".tsx"));
      const helperRel = `src/tracepilot-browser-profiler.${isTs ? "ts" : "js"}`;
      const helperPath = getPath(helperRel);

      const helperCode = `// Browser-safe Continuous Profiling (W3C JS Self-Profiling + LongAnimationFrame + LongTask + Heap)
const PROFILE_ENDPOINT = '${profileEndpoint}';
const PROJECT_ID = '${projectId}';
const SERVICE_NAME = '${serviceName}';

let started = false;

export function startBrowserProfiling() {
  if (typeof window === 'undefined' || started) return;
  started = true;

  const buffer = [];
  let profilerInstance = null;

  // 1. Optional W3C JS Self-Profiling API (Chromium with Document-Policy: js-profiling)
  try {
    const ProfilerCtor = window.Profiler;
    if (typeof ProfilerCtor === 'function') {
      profilerInstance = new ProfilerCtor({ sampleInterval: 10, maxBufferSize: 1000 });
    }
  } catch {
    profilerInstance = null;
  }

  // 2. Universal Main-Thread LongTask, LoAF & Measure Observers
  try {
    if (typeof PerformanceObserver === 'function') {
      const supported = PerformanceObserver.supportedEntryTypes || [];
      if (supported.includes('long-animation-frame')) {
        const loafObs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const scripts = Array.isArray(entry.scripts) && entry.scripts.length > 0 ? entry.scripts : [null];
            for (const s of scripts) {
              const fn = s?.sourceFunctionName || s?.invoker || 'frame-work';
              const src = s?.sourceURL ? String(s.sourceURL).split('/').pop() : 'script';
              const dur = Math.max(1, Math.round((s?.duration || entry.duration || 10) * 1000));
              buffer.push({
                stackTrace: ['browser', 'render-loop', window.location.pathname || '/', String(src), String(fn)],
                value: dur,
              });
            }
          }
        });
        loafObs.observe({ type: 'long-animation-frame', buffered: true });
      }
      const obsTypes = ['longtask', 'measure'].filter((t) => supported.includes(t));
      if (obsTypes.length > 0) {
        const obs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const duration = Math.max(1, Math.round(entry.duration));
            const attribution = entry.attribution?.[0]?.containerName || entry.attribution?.[0]?.name || entry.name || 'script';
            buffer.push({
              stackTrace: ['browser', 'main-thread', entry.entryType || 'longtask', String(attribution)],
              value: duration * 1000,
            });
          }
        });
        obs.observe({ entryTypes: obsTypes });
      }
    }
  } catch {}

  const postSamples = (profileType, samples) => {
    if (!samples || samples.length === 0) return;
    const payload = JSON.stringify({ profileType, serviceName: SERVICE_NAME, samples });
    fetch(PROFILE_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-project-id': PROJECT_ID,
        'x-service-name': SERVICE_NAME,
        'x-profile-type': profileType,
      },
      body: payload,
      keepalive: payload.length < 60000,
    }).catch(() => {});
  };

  const flush = async () => {
    const cpuSamples = buffer.splice(0, buffer.length);

    // Sample navigation/paint/resource timings when no blocking tasks were buffered
    if (cpuSamples.length === 0) {
      const route = window.location.pathname || '/';
      const nav = performance.getEntriesByType('navigation')[0];
      if (nav) {
        cpuSamples.push({
          stackTrace: ['browser', 'page-lifecycle', route, 'dom-interactive'],
          value: Math.max(1000, Math.round((nav.domInteractive || 50) * 1000)),
        });
      }
      const resources = performance.getEntriesByType('resource').slice(-10);
      for (const r of resources) {
        const name = String(r.name || '').split('?')[0].split('/').pop() || r.initiatorType || 'asset';
        if (name && !String(r.name || '').includes('/profiles/v1/profiles')) {
          cpuSamples.push({
            stackTrace: ['browser', 'network-parse', route, r.initiatorType || 'fetch', name],
            value: Math.max(1000, Math.round((r.duration || 5) * 1000)),
          });
        }
      }
    }

    if (profilerInstance && typeof profilerInstance.stop === 'function') {
      try {
        const trace = await profilerInstance.stop();
        if (trace?.samples && Array.isArray(trace.frames) && Array.isArray(trace.stacks)) {
          for (const sample of trace.samples.slice(0, 500)) {
            const chain = [];
            let stackId = sample.stackId;
            while (stackId !== undefined && trace.stacks[stackId]) {
              const st = trace.stacks[stackId];
              const frame = trace.frames[st.frameId];
              if (frame?.name) chain.unshift(frame.name);
              stackId = st.parentId;
            }
            if (chain.length > 0) {
              cpuSamples.push({ stackTrace: ['browser', ...chain], value: 10000 });
            }
          }
        }
        const ProfilerCtor = window.Profiler;
        profilerInstance = typeof ProfilerCtor === 'function'
          ? new ProfilerCtor({ sampleInterval: 10, maxBufferSize: 1000 })
          : null;
      } catch {}
    }

    postSamples('cpu', cpuSamples);

    const mem = performance.memory;
    if (mem?.usedJSHeapSize) {
      const route = window.location.pathname || '/';
      postSamples('memory', [
        {
          stackTrace: ['browser', 'v8-heap', route, 'usedJSHeapSize'],
          value: Math.round(mem.usedJSHeapSize),
        },
        ...(mem.totalJSHeapSize
          ? [{
              stackTrace: ['browser', 'v8-heap', route, 'heapOverhead'],
              value: Math.max(1, Math.round(mem.totalJSHeapSize - mem.usedJSHeapSize)),
            }]
          : []),
      ]);
    }
  };

  setTimeout(() => { void flush(); }, 5000);
  setInterval(() => { void flush(); }, 30000);
}
`;
      await addBlob(helperPath, helperCode);

      if (svc.entryFile && !svc.entryFile.endsWith(".html")) {
        const entryObj = await github.getFileContent(repoOwner, repoName, svc.entryFile, newBranchName).catch(() => null);
        if (entryObj) {
          const importRel = `./${stripRoot(svc.targetRoot, helperPath).replace(/^src\//, "").replace(/\.(ts|js)$/, "")}`;
          const prompt = `Import \`startBrowserProfiling\` from '${importRel}' and call \`startBrowserProfiling();\` cleanly once on startup in ${svc.entryFile}.
Do NOT import @datadog/pprof. If \`startBrowserProfiling\` already exists, leave it idempotent without duplicating.
Original:
\`\`\`
${entryObj.content}
\`\`\`
Return ONLY the raw modified file content (no markdown fences).`;
          const res = await model.generateContent(prompt);
          await trackAiUsage(user._id, project._id, "auto_pr_fix").catch(() => {});
          const updated = extractCodeBlock(res.response.text());
          if (updated && updated !== entryObj.content) {
            await addBlob(svc.entryFile, updated);
          }
        }
      }
      continue;
    }

    // CASE B: Node.js Backends & Next.js Node server runtime
    // Dual-engine: uses @datadog/pprof when its native binary loads on the host ABI,
    // and automatically falls back to built-in V8 node:inspector + node:v8 (zero native dependencies, works on Node 18-24+).
    if (NODE_BACKEND_FRAMEWORKS.has(fw) || fw === "next") {
      const pkgJson = svc.manifests?.pkgJson ? structuredClone(svc.manifests.pkgJson) : null;
      const hasLockfile = Array.isArray(detected.cleanTree) && detected.cleanTree.includes(getPath("package-lock.json"));
      const existingPprofVer =
        pkgJson?.dependencies?.["@datadog/pprof"] ||
        pkgJson?.optionalDependencies?.["@datadog/pprof"] ||
        null;
      const hasBrokenOrOldPprof = Boolean(existingPprofVer && /(^\^?3\.|^\^?4\.|3\.7\.0)/.test(String(existingPprofVer)));

      if (pkgJson && svc.manifests?.pkgFile && (hasBrokenOrOldPprof || (!existingPprofVer && !hasLockfile))) {
        if (pkgJson.dependencies?.["@datadog/pprof"]) {
          pkgJson.dependencies["@datadog/pprof"] = "^5.21.0";
        } else {
          if (!pkgJson.optionalDependencies) pkgJson.optionalDependencies = {};
          pkgJson.optionalDependencies["@datadog/pprof"] = "^5.21.0";
        }
        await addBlob(getPath("package.json"), JSON.stringify(pkgJson, null, 2));
      }

      const targetEntry =
        fw === "next"
          ? svc.entryFile?.includes("instrumentation")
            ? svc.entryFile
            : getPath(svc.hasSrcDir ? "src/instrumentation.ts" : "instrumentation.ts")
          : svc.entryFile;

      const isTs = Boolean(targetEntry?.endsWith(".ts") || targetEntry?.endsWith(".tsx"));
      const isEsm = Boolean(
        svc.isESM ||
        isTs ||
        pkgJson?.type === "module"
      );
      const hasSrc = Boolean(svc.hasSrcDir || (targetEntry && stripRoot(svc.targetRoot, targetEntry).startsWith("src/")));
      const helperRel = `${hasSrc ? "src/" : ""}tracepilot-node-profiler.${isTs ? "ts" : "js"}`;
      const helperPath = getPath(helperRel);

      const nodeHelperCode = `${
        isEsm
          ? "import inspector from 'node:inspector';\nimport v8 from 'node:v8';\nimport { createRequire } from 'node:module';\nconst _require = createRequire(import.meta.url);"
          : "const inspector = require('node:inspector');\nconst v8 = require('node:v8');\nconst _require = require;"
      }

const PROFILE_ENDPOINT = process.env.TRACEPILOT_PROFILE_URL || '${profileEndpoint}';
const PROJECT_ID = process.env.TRACEPILOT_PROJECT_ID || '${projectId}';
const SERVICE_NAME = process.env.TRACEPILOT_SERVICE_NAME || '${serviceName}';

let pprof = null;
try {
  const mod = _require('@datadog/pprof');
  if (mod?.time?.profile && mod?.heap?.profile && mod?.encode) {
    pprof = mod;
  }
} catch {}

let profilerStarted = false;

async function postBinaryProfile(buf, profileType) {
  if (!buf || !buf.length) return;
  try {
    const res = await fetch(PROFILE_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-project-id': PROJECT_ID,
        'x-service-name': SERVICE_NAME,
        'x-profile-type': profileType,
      },
      body: buf,
    });
    if (!res.ok) console.warn('[TracePilot Profiler] Upload HTTP ' + res.status);
  } catch (err) {
    console.warn('[TracePilot Profiler] Upload skipped:', err?.message || err);
  }
}

async function postJsonSamples(samples, profileType) {
  if (!samples || !samples.length) return;
  try {
    const res = await fetch(PROFILE_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-project-id': PROJECT_ID,
        'x-service-name': SERVICE_NAME,
        'x-profile-type': profileType,
      },
      body: JSON.stringify({ profileType, serviceName: SERVICE_NAME, samples }),
    });
    if (!res.ok) console.warn('[TracePilot Profiler] JSON upload HTTP ' + res.status);
  } catch (err) {
    console.warn('[TracePilot Profiler] JSON upload skipped:', err?.message || err);
  }
}

function buildV8CpuSamples(profile) {
  const nodes = profile?.nodes || [];
  const nodeMap = new Map();
  const parentMap = new Map();
  for (const n of nodes) {
    nodeMap.set(n.id, n);
    if (Array.isArray(n.children)) {
      for (const cid of n.children) parentMap.set(cid, n.id);
    }
  }
  const agg = new Map();
  for (const n of nodes) {
    const hits = Number(n.hitCount || 0);
    if (hits <= 0) continue;
    const stack = [];
    let cur = n;
    const seen = new Set();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      const cf = cur.callFrame || {};
      const fn = cf.functionName || '(anonymous)';
      if (fn !== '(root)' && fn !== '(idle)') {
        const file = cf.url ? String(cf.url).split('/').pop() : 'native';
        stack.unshift(fn + ' (' + file + ':' + ((cf.lineNumber ?? 0) + 1) + ')');
      }
      const pid = parentMap.get(cur.id);
      cur = pid !== undefined ? nodeMap.get(pid) : undefined;
    }
    if (stack.length > 0) {
      const key = stack.join(';');
      agg.set(key, (agg.get(key) || 0) + hits * 1000000);
    }
  }
  const list = Array.from(agg.entries()).map(([k, value]) => ({
    stackTrace: ['nodejs', ...k.split(';')],
    value,
  }));
  if (list.length === 0) {
    list.push({ stackTrace: ['nodejs', 'event-loop', 'idle'], value: 1000000 });
  }
  return list;
}

function captureCpuViaInspector(durationMs = 5000) {
  return new Promise((resolve, reject) => {
    const session = new inspector.Session();
    session.connect();
    session.post('Profiler.enable', (err) => {
      if (err) { try { session.disconnect(); } catch {} return reject(err); }
      session.post('Profiler.setSamplingInterval', { interval: 1000 }, () => {
        session.post('Profiler.start', (err2) => {
          if (err2) { try { session.disconnect(); } catch {} return reject(err2); }
          const t = setTimeout(() => {
            session.post('Profiler.stop', (err3, res) => {
              try { session.disconnect(); } catch {}
              if (err3) return reject(err3);
              resolve(buildV8CpuSamples(res?.profile));
            });
          }, durationMs);
          t.unref?.();
        });
      });
    });
  });
}

${isEsm ? "export " : ""}function startNodeProfiling() {
  if (profilerStarted) return;
  if (${fw === "next" ? "process.env.NEXT_RUNTIME && process.env.NEXT_RUNTIME !== 'nodejs'" : "false"}) return;
  profilerStarted = true;

  if (pprof) {
    try {
      pprof.heap.start(128 * 1024, 64);
    } catch (err) {
      console.warn('[TracePilot Profiler] Native heap init failed, using V8 inspector fallback:', err?.message || err);
      pprof = null;
    }
  }

  let running = false;
  const captureAndFlush = async () => {
    if (running) return;
    running = true;
    try {
      if (pprof) {
        const cpuProf = await pprof.time.profile({ durationMillis: 5000 });
        const cpuBuf = await pprof.encode(cpuProf);
        await postBinaryProfile(cpuBuf, 'cpu');

        const heapProf = pprof.heap.profile();
        const heapBuf = await pprof.encode(heapProf);
        await postBinaryProfile(heapBuf, 'memory');
      } else {
        const cpuSamples = await captureCpuViaInspector(5000);
        await postJsonSamples(cpuSamples, 'cpu');

        const heapSamples = v8.getHeapSpaceStatistics()
          .map((s) => ({
            stackTrace: ['nodejs', 'v8-heap', s.space_name],
            value: Math.max(0, Math.round(s.space_used_size)),
          }))
          .filter((s) => s.value > 0);
        await postJsonSamples(heapSamples, 'memory');
      }
    } catch (err) {
      console.warn('[TracePilot Profiler] Sample error:', err?.message || err);
    } finally {
      running = false;
    }
  };

  setTimeout(() => { void captureAndFlush(); }, 3000).unref?.();
  setInterval(() => { void captureAndFlush(); }, 30000).unref?.();
}
${isEsm ? "" : "\nmodule.exports = { startNodeProfiling };\n"}`;
      await addBlob(helperPath, nodeHelperCode);

      if (targetEntry) {
        const existing = await github.getFileContent(repoOwner, repoName, targetEntry, newBranchName).catch(() => null);
        if (existing) {
          const entryRelFromRoot = stripRoot(svc.targetRoot, targetEntry);
          const helperRelFromRoot = stripRoot(svc.targetRoot, helperPath).replace(/\.(ts|js)$/, "");
          const entryDirParts = entryRelFromRoot.split("/").slice(0, -1);
          const helperParts = helperRelFromRoot.split("/");
          while (entryDirParts.length > 0 && helperParts.length > 1 && entryDirParts[0] === helperParts[0]) {
            entryDirParts.shift();
            helperParts.shift();
          }
          const relImport = `${entryDirParts.length === 0 ? "./" : "../".repeat(entryDirParts.length)}${helperParts.join("/")}`;

          const prompt = `Import \`startNodeProfiling\` from '${relImport}' and call \`startNodeProfiling();\` cleanly once on startup in ${targetEntry}.
Module style: ${isEsm ? "ES Module import" : "CommonJS require"}.
${fw === "next" ? "CRITICAL: Guard profiling with \`if (process.env.NEXT_RUNTIME === 'nodejs')\` inside \`register()\`." : ""}
If inline @datadog/pprof profiling code already exists in this file, remove the inline @datadog/pprof loop and replace it cleanly with \`startNodeProfiling();\` from '${relImport}'.
Original:
\`\`\`
${existing.content}
\`\`\`
Return ONLY raw modified code (no markdown fences).`;
          const res = await model.generateContent(prompt);
          await trackAiUsage(user._id, project._id, "auto_pr_fix").catch(() => {});
          const updated = extractCodeBlock(res.response.text());
          if (updated && updated !== existing.content) {
            await addBlob(targetEntry, updated);
          }
        }
      }
      continue;
    }

    // CASE C: Python Backends (send JSON folded samples compatible with Ingestor!)
    if (PYTHON_FRAMEWORKS.has(fw)) {
      const reqFile = svc.manifests?.reqFile;
      if (reqFile) {
        const lower = reqFile.content.toLowerCase();
        const extra = ["yappi", "requests"].filter((d) => !lower.includes(d));
        if (extra.length > 0) {
          await addBlob(getPath("requirements.txt"), `${reqFile.content.trim()}\n${extra.join("\n")}\n`);
        }
      }
      if (svc.entryFile) {
        const entryObj = await github.getFileContent(repoOwner, repoName, svc.entryFile, newBranchName).catch(() => null);
        if (entryObj) {
          const prompt = `Add continuous CPU & memory profiling in Python using \`yappi\`, \`tracemalloc\`, and \`requests\`.
Start a daemon thread on startup that profiles for 10s every 60s and POSTs JSON \`{"profileType": "cpu", "serviceName": "${serviceName}", "samples": [{"stackTrace": ["python", func_name], "value": total_ns}]}\` to '${profileEndpoint}' with headers \`{"x-project-id": "${projectId}", "x-service-name": "${serviceName}", "x-profile-type": "cpu", "Content-Type": "application/json"}\` (and similarly tracemalloc top allocations for \`memory\`).
If profiling already exists, update cleanly without duplicating.
Original (${svc.entryFile}):
\`\`\`python
${entryObj.content}
\`\`\`
Return ONLY raw Python code (no markdown fences).`;
          const res = await model.generateContent(prompt);
          await trackAiUsage(user._id, project._id, "auto_pr_fix").catch(() => {});
          const updated = extractCodeBlock(res.response.text());
          if (updated && updated !== entryObj.content) {
            await addBlob(svc.entryFile, updated);
          }
        }
      }
      continue;
    }

    // CASE D: Go Backends
    if (GO_FRAMEWORKS.has(fw) && svc.entryFile) {
      const entryObj = await github.getFileContent(repoOwner, repoName, svc.entryFile, newBranchName).catch(() => null);
      if (entryObj) {
        const prompt = `Add Go Continuous Profiling using standard library \`runtime/pprof\`, \`bytes\`, \`net/http\`, and \`time\`.
Launch a background goroutine from main() capturing 10s CPU profile + Heap profile every 60s and HTTP POSTing pprof bytes to '${profileEndpoint}' with headers \`x-project-id: ${projectId}\`, \`x-service-name: ${serviceName}\`, \`x-profile-type: cpu|memory\`, \`Content-Type: application/octet-stream\`.
Original (${svc.entryFile}):
\`\`\`go
${entryObj.content}
\`\`\`
Return ONLY raw Go code (no markdown fences).`;
        const res = await model.generateContent(prompt);
        await trackAiUsage(user._id, project._id, "auto_pr_fix").catch(() => {});
        const updated = extractCodeBlock(res.response.text());
        if (updated && updated !== entryObj.content) {
          await addBlob(svc.entryFile, updated);
        }
      }
    }
  }

  if (treeEntries.length === 0) {
    throw new Error("Could not find a suitable entry file to auto-inject profiling.");
  }

  const baseTreeRes = await github.api.get(`/repos/${repoOwner}/${repoName}/git/trees/${defaultSha}`);
  const newTreeRes = await github.api.post(`/repos/${repoOwner}/${repoName}/git/trees`, {
    base_tree: baseTreeRes.data.sha,
    tree: treeEntries,
  });

  const commitRes = await github.api.post(`/repos/${repoOwner}/${repoName}/git/commits`, {
    message: "feat: inject Continuous Profiling Setup",
    tree: newTreeRes.data.sha,
    parents: [defaultSha],
  });

  await github.api.patch(`/repos/${repoOwner}/${repoName}/git/refs/heads/${newBranchName}`, {
    sha: commitRes.data.sha,
  });

  const prBody = `DeployAI automatically configured Continuous Profiling (${detected.frameworkLabel}) for your project.\n\nDetected Mode: \`${detected.profilingMode}\`\n\nFiles modified:\n${modifiedFiles.map((f) => `- \`${f}\``).join("\n")}\n\n*Safety note: Please review carefully before merging.*`;
  const pr = await github.createPullRequest(
    repoOwner,
    repoName,
    "feat: inject Continuous Profiling Setup",
    prBody,
    newBranchName,
    defaultBranch
  );

  return {
    prUrl: pr.html_url,
    prNumber: pr.number,
    branch: newBranchName,
    files: modifiedFiles,
    framework: detected.framework,
    frameworkLabel: detected.frameworkLabel,
    profilingMode: detected.profilingMode,
    isFrontendOnly: detected.isFrontendOnly,
  };
}

export async function verifyProfilingDeep({ project, user, req }) {
  if (!project.analytics) project.analytics = {};
  let dirty = false;
  if (!project.analytics.trackingId) {
    project.analytics.trackingId = generateProjectToken(project._id.toString());
    dirty = true;
  }
  if (!project.analytics.rumWriteKey) {
    project.analytics.rumWriteKey = crypto.randomBytes(16).toString("hex");
    dirty = true;
  }
  if (dirty) await project.save();
  await syncProjectToPostgres(project);

  const candidateIds = [...new Set([project._id.toString(), project.slug].filter(Boolean))];
  const analyticsApiUrl = (process.env.ANALYTICS_API_URL || "http://localhost:4318").replace(/\/+$/, "");
  const cookieName = process.env.COOKIE_NAME || "deployai_token";
  const cookieToken = req.cookies?.[cookieName];
  const authHeader = cookieToken ? `Bearer ${cookieToken}` : req.headers?.authorization || "";

  let services = [];
  let cpuSamples = 0;
  let memorySamples = 0;
  let lastEventAt = null;
  let clickhouseError = null;

  // 1. Direct ClickHouse profiles audit
  try {
    const { clickhouse } = await import("../../config/clickhouse.js");
    const rs = await clickhouse.query({
      query: `SELECT service_name, profile_type, count() AS cnt, max(timestamp) AS latest FROM profiles WHERE project_id IN ({ids:Array(String)}) GROUP BY service_name, profile_type`,
      query_params: { ids: candidateIds },
      format: "JSONEachRow",
    });
    const rows = await rs.json();
    const svcSet = new Set();
    for (const r of rows || []) {
      if (r.service_name) svcSet.add(r.service_name);
      const cnt = Number(r.cnt || 0);
      if (r.profile_type === "memory") memorySamples += cnt;
      else cpuSamples += cnt;
      if (r.latest) {
        const d = new Date(String(r.latest).replace(" ", "T") + "Z");
        if (!Number.isNaN(d.getTime()) && (!lastEventAt || d > lastEventAt)) {
          lastEventAt = d;
        }
      }
    }
    services = [...svcSet];
  } catch (chErr) {
    clickhouseError = chErr?.message || "ClickHouse query failed";
    console.warn("[VerifyProfiling] ClickHouse profiles check failed:", clickhouseError);
  }

  // 2. Fallback Analytics API /profiles/services check
  if (services.length === 0) {
    for (const pid of candidateIds) {
      try {
        const resp = await axios.get(`${analyticsApiUrl}/profiles/services`, {
          params: { projectId: pid },
          headers: authHeader ? { Authorization: authHeader } : {},
          timeout: 4000,
        });
        if (Array.isArray(resp.data?.services) && resp.data.services.length > 0) {
          services = resp.data.services;
          break;
        }
      } catch {}
    }
  }

  // 3. GitHub check for open profiling PR, profiler files, or incompatible @datadog/pprof versions
  const repoCheck = { checked: false, profilerFound: false, openPrUrl: null, openPrNumber: null, matchedFiles: [], warnings: [] };
  if (user?.githubAccessTokenEncrypted) {
    try {
      const { GitHubService } = await import("../providers/github.service.js");
      const { decryptSecret } = await import("../../utils/encryption.js");
      const github = new GitHubService(decryptSecret(user.githubAccessTokenEncrypted));
      let { repoOwner, repoName, repoFullName } = project;
      if (!repoOwner && repoFullName) [repoOwner, repoName] = repoFullName.split("/");
      if (repoOwner && repoName) {
        const branch = project.selectedBranch || project.defaultBranch || (await github.getDefaultBranch(repoOwner, repoName));
        const sha = await github.getBranchSha(repoOwner, repoName, branch).catch(() => branch);
        const tree = await github.getRepoTree(repoOwner, repoName, sha);
        const profilerMatches = tree.filter(
          (p) =>
            p.includes("tracepilot-browser-profiler") ||
            p.includes("tracepilot-node-profiler") ||
            p.endsWith("instrumentation.ts") ||
            p.endsWith("instrumentation.js")
        );
        const pkgPaths = tree.filter((p) => p === "package.json" || (p.endsWith("/package.json") && !p.includes("node_modules"))).slice(0, 4);
        for (const pp of pkgPaths) {
          const pkgFile = await github.getFileContent(repoOwner, repoName, pp, branch).catch(() => null);
          if (pkgFile?.content?.includes("@datadog/pprof")) {
            profilerMatches.push(pp);
            try {
              const pkgJson = JSON.parse(pkgFile.content);
              const ver = String(pkgJson?.dependencies?.["@datadog/pprof"] || pkgJson?.optionalDependencies?.["@datadog/pprof"] || "");
              if (/3\.7\.0/.test(ver)) {
                repoCheck.warnings.push(`${pp} pins @datadog/pprof@${ver}, which does not exist on npm and breaks builds.`);
              } else if (/(^\^?3\.|^\^?4\.)/.test(ver)) {
                repoCheck.warnings.push(`${pp} uses legacy @datadog/pprof@${ver} (lacks Node 22/24 prebuilds). Re-run AI Inject to add node:inspector fallback.`);
              }
            } catch {}
          }
        }

        try {
          const pulls = await github.api.get(`/repos/${repoOwner}/${repoName}/pulls`, {
            params: { state: "open", per_page: 10 },
          });
          const openPr = (pulls.data || []).find(
            (pr) =>
              pr.head?.ref?.startsWith("deployai/profiling-inject") ||
              pr.title?.toLowerCase().includes("continuous profiling")
          );
          if (openPr) {
            repoCheck.openPrUrl = openPr.html_url;
            repoCheck.openPrNumber = openPr.number;
          }
        } catch {}

        repoCheck.checked = true;
        repoCheck.matchedFiles = profilerMatches;
        repoCheck.profilerFound = profilerMatches.length > 0;
      }
    } catch {}
  }

  // 3b. ClickHouse spans diagnostics when 0 samples are present (detects CORS / upload failures or Node 24 ABI issues)
  const diagnostics = [...(repoCheck.warnings || [])];
  if (services.length === 0 && !clickhouseError) {
    try {
      const { clickhouse } = await import("../../config/clickhouse.js");
      const failRs = await clickhouse.query({
        query: `
          SELECT count() AS cnt,
                 any(attributes['http.status_code']) AS statusCode,
                 any(attributes['http.status_text']) AS statusText,
                 any(attributes['http.url']) AS url
          FROM spans
          WHERE project_id IN ({ids:Array(String)})
            AND start_time >= now() - INTERVAL 24 HOUR
            AND position(lower(toString(attributes['http.url'])), '/profiles/v1/profiles') > 0
            AND toString(attributes['http.status_code']) != '202'
        `,
        query_params: { ids: candidateIds },
        format: "JSONEachRow",
      });
      const failRows = await failRs.json();
      const failedCount = Number(failRows?.[0]?.cnt || 0);
      if (failedCount > 0) {
        const sc = String(failRows[0].statusCode || "0");
        const st = String(failRows[0].statusText || "Failed to fetch");
        diagnostics.push(
          sc === "0"
            ? `Browser profiler attempted ${failedCount} POST(s) to ${failRows[0].url || "ingest endpoint"} but hit network/CORS error ("${st}"). Ensure the DeployAI ingest server is updated/deployed with Access-Control-Allow-Headers including traceparent.`
            : `Profiler endpoint returned HTTP ${sc} (${st}) on ${failedCount} upload attempt(s).`
        );
      }

      const rtRs = await clickhouse.query({
        query: `
          SELECT any(attributes['process.runtime.version']) AS nodeVer
          FROM spans
          WHERE project_id IN ({ids:Array(String)})
            AND start_time >= now() - INTERVAL 24 HOUR
            AND attributes['process.runtime.name'] = 'nodejs'
        `,
        query_params: { ids: candidateIds },
        format: "JSONEachRow",
      });
      const rtRows = await rtRs.json();
      const nodeVer = String(rtRows?.[0]?.nodeVer || "").trim();
      const major = Number(nodeVer.split(".")[0] || 0);
      if (major >= 22 && !repoCheck.matchedFiles?.some((f) => f.includes("tracepilot-node-profiler"))) {
        diagnostics.push(`Backend is running Node.js v${nodeVer} without tracepilot-node-profiler (V8 node:inspector fallback); @datadog/pprof lacks prebuilt binaries on Node ${major}. Run Analyze & Auto-Inject (AI) to upgrade backend profiling.`);
      }
    } catch {}
  }

  // 4. Probe live deployment
  const liveProbe = [];
  try {
    const deployments = await Deployment.find({
      projectId: project._id,
      status: { $in: ["success", "completed"] },
      deploymentUrl: { $exists: true, $ne: null },
    })
      .sort({ createdAt: -1 })
      .limit(4)
      .lean();
    for (const d of deployments) {
      if (!d.deploymentUrl || liveProbe.some((p) => p.url === d.deploymentUrl)) continue;
      const start = Date.now();
      try {
        const r = await axios.get(d.deploymentUrl, { timeout: 5000, validateStatus: () => true });
        liveProbe.push({ type: d.type, url: d.deploymentUrl, reachable: r.status < 500, statusCode: r.status, latencyMs: Date.now() - start });
      } catch (e) {
        liveProbe.push({ type: d.type, url: d.deploymentUrl, reachable: false, error: e.message, latencyMs: Date.now() - start });
      }
      if (liveProbe.length >= 2) break;
    }
  } catch {}

  const verified = services.length > 0 || cpuSamples > 0 || memorySamples > 0;
  let message = verified
    ? `Active profiling verified across ${services.length || 1} service(s).`
    : "No profiling data received yet.";

  if (!verified) {
    if (clickhouseError) {
      message = `ClickHouse error while querying profiles: ${clickhouseError}`;
    } else if (diagnostics.length > 0) {
      message = diagnostics.join(" ");
    } else if (repoCheck.openPrNumber && !repoCheck.profilerFound) {
      message = `Profiling PR #${repoCheck.openPrNumber} is still open on GitHub. Merge it and redeploy before verifying.`;
    } else if (repoCheck.checked && !repoCheck.profilerFound) {
      message = "No profiler instrumentation detected on your default branch. Run Deep Analyze & Raise PR first.";
    } else if (repoCheck.profilerFound) {
      message = "Profiler code is present in your repo, but ClickHouse has 0 samples yet. Ensure your latest commit is deployed and open your live app for ~15–30 seconds to allow the first flush.";
    }
  }

  return {
    verified,
    services,
    cpuSamples,
    memorySamples,
    lastEventAt: lastEventAt ? lastEventAt.toISOString() : null,
    repoCheck,
    diagnostics,
    liveProbe,
    clickhouseError,
    message,
  };
}
