import { GoogleGenerativeAI } from "@google/generative-ai";
import { trackAiUsage } from "../../utils/aiTracker.js";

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

const NODE_FAMILY = new Set([
  "next",
  "react",
  "vue",
  "svelte",
  "nuxt",
  "sveltekit",
  "remix",
  "astro",
  "angular",
  "express",
  "fastify",
  "nestjs",
  "koa",
  "hapi",
  "hono",
  "node",
]);

const PYTHON_FAMILY = new Set(["python", "fastapi", "flask", "django"]);
const GO_FAMILY = new Set(["go", "gin", "fiber", "echo", "chi"]);
const BACKEND_NODE_FAMILY = new Set(["express", "fastify", "nestjs", "koa", "hapi", "hono", "node"]);

/**
 * Generates treeEntries & modifiedFiles for a single detected service target
 * across Next.js, Node backends, React/Vue/Svelte/Angular/HTML frontends, Python, and Go.
 */
export async function generateServiceInjection({
  svc,
  project,
  userId,
  github,
  repoOwner,
  repoName,
  branch,
  ingestorBase,
  model,
}) {
  const treeEntries = [];
  const modifiedFiles = [];
  const framework = svc.framework || svc.language;
  const getPath = (p) => joinRoot(svc.targetRoot, p);
  const projectId = project._id.toString();
  const signedToken = project.analytics?.trackingId || projectId;
  const serviceName =
    svc.targetRoot && svc.targetRoot !== "."
      ? `${project.repoName}-${svc.targetRoot.split("/").pop()}`
      : project.repoName;

  async function addBlob(filePath, content) {
    const blobRes = await github.api.post(`/repos/${repoOwner}/${repoName}/git/blobs`, {
      content,
      encoding: "utf-8",
    });
    treeEntries.push({ path: filePath, mode: "100644", type: "blob", sha: blobRes.data.sha });
    modifiedFiles.push(filePath);
  }

  // 1. Package dependencies update
  const pkgFile = svc.manifests?.pkgFile;
  const pkgJson = svc.manifests?.pkgJson ? structuredClone(svc.manifests.pkgJson) : null;
  if (NODE_FAMILY.has(framework) && ["next", "react", ...BACKEND_NODE_FAMILY].includes(framework) && pkgJson && pkgFile) {
    if (!pkgJson.dependencies) pkgJson.dependencies = {};
    pkgJson.dependencies["@swapnil454/tracepilot"] = "^0.2.15";
    await addBlob(getPath("package.json"), JSON.stringify(pkgJson, null, 2));
  }

  if (PYTHON_FAMILY.has(framework)) {
    const basePyDeps = [
      "opentelemetry-api",
      "opentelemetry-sdk",
      "opentelemetry-exporter-otlp-proto-http",
      "opentelemetry-instrumentation-requests",
    ];
    if (framework === "fastapi") basePyDeps.push("opentelemetry-instrumentation-fastapi");
    else if (framework === "flask") basePyDeps.push("opentelemetry-instrumentation-flask");
    else if (framework === "django") basePyDeps.push("opentelemetry-instrumentation-django");

    const reqFile = svc.manifests?.reqFile;
    const pyprojectFile = svc.manifests?.pyprojectFile;
    if (reqFile) {
      const existingLower = reqFile.content.toLowerCase();
      const missingDeps = basePyDeps.filter((d) => !existingLower.includes(d));
      if (missingDeps.length > 0) {
        const updatedReq = `${reqFile.content.trim()}\n${missingDeps.join("\n")}\n`;
        await addBlob(getPath("requirements.txt"), updatedReq);
      }
    } else if (pyprojectFile) {
      const prompt = `Inject these missing dependencies into this pyproject.toml safely: ${basePyDeps.join(", ")}.
Original:
\`\`\`
${pyprojectFile.content}
\`\`\`
Return ONLY the modified raw pyproject.toml content.`;
      const result = await model.generateContent(prompt);
      const newToml = extractCodeBlock(result.response.text());
      if (newToml && newToml !== pyprojectFile.content) {
        await addBlob(getPath("pyproject.toml"), newToml);
      }
    }
  }

  // 2. Next.js instrumentation
  if (framework === "next") {
    const hasSrc = Boolean(svc.hasSrcDir);
    const usesTs =
      svc.entryFile?.endsWith(".ts") ||
      svc.entryFile?.endsWith(".tsx") ||
      Boolean(await github.getFileContent(repoOwner, repoName, getPath("tsconfig.json"), branch).catch(() => null));

    const instExt = usesTs ? "ts" : "js";
    const instrumentationPath = getPath(hasSrc ? `src/instrumentation.${instExt}` : `instrumentation.${instExt}`);

    const instrumentationContent = `process.env.TRACEPILOT_PROJECT_ID = process.env.TRACEPILOT_PROJECT_ID || '${projectId}';
process.env.TRACEPILOT_TOKEN = process.env.TRACEPILOT_TOKEN || '${signedToken}';
process.env.TRACEPILOT_SERVICE_NAME = process.env.TRACEPILOT_SERVICE_NAME || '${serviceName}';
process.env.TRACEPILOT_INGESTOR_URL = process.env.TRACEPILOT_INGESTOR_URL || '${ingestorBase}';
process.env.TRACEPILOT_ENVIRONMENT = process.env.TRACEPILOT_ENVIRONMENT || 'production';

import { initTracer, setupGlobalErrorCapture } from '@swapnil454/tracepilot';

export function register() {
  initTracer();
  setupGlobalErrorCapture();
}
`;
    await addBlob(instrumentationPath, instrumentationContent);

    // Only Next < 15 needs experimental.instrumentationHook in next.config.*
    if (!svc.nextMajor || svc.nextMajor < 15) {
      for (const ext of ["next.config.ts", "next.config.mjs", "next.config.js"]) {
        const cfgPath = getPath(ext);
        const cfgFile = await github.getFileContent(repoOwner, repoName, cfgPath, branch).catch(() => null);
        if (cfgFile && !cfgFile.content.includes("instrumentationHook")) {
          const prompt = `You are an expert Next.js developer.
Enable \`experimental: { instrumentationHook: true }\` in this config file without removing any existing configuration.

Original File (${cfgPath}):
\`\`\`
${cfgFile.content}
\`\`\`

Return ONLY the raw modified file content.`;
          const res = await model.generateContent(prompt);
          const updatedCfg = extractCodeBlock(res.response.text());
          if (updatedCfg && updatedCfg !== cfgFile.content) {
            await addBlob(cfgPath, updatedCfg);
          }
          break;
        }
      }
    }
    return { treeEntries, modifiedFiles };
  }

  // 3. Other browser/HTML/Vite frameworks without @swapnil454/tracepilot React provider (Vue, Svelte, Astro, Angular, Static HTML)
  if (["vue", "svelte", "angular"].includes(framework) && svc.entryFile) {
    const isTs = svc.entryFile.endsWith(".ts");
    const helperRel = `src/tracepilot-browser.${isTs ? "ts" : "js"}`;
    const helperPath = getPath(helperRel);
    const helperCode = `// Auto-generated by DeployAI Observability
const INGESTOR_BASE = '${ingestorBase}';
const PROJECT_ID = '${projectId}';
const SERVICE_NAME = '${serviceName}';

export function initBrowserTelemetry() {
  if (typeof window === 'undefined') return;
  const postRum = (events) => {
    fetch(INGESTOR_BASE + '/v1/rum', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tracepilot-project-id': PROJECT_ID },
      body: JSON.stringify({
        sessionId: sessionStorage.getItem('tp_sid') || (() => { const s = Math.random().toString(36).slice(2); sessionStorage.setItem('tp_sid', s); return s; })(),
        url: window.location.href,
        user_agent: navigator.userAgent,
        events,
      }),
      keepalive: true,
    }).catch(() => {});
  };
  const sendSpan = (name, isError = false, message = '') => {
    const nowNano = String(Date.now() * 1000000);
    const hex = (len) => Array.from({ length: len }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    fetch(INGESTOR_BASE + '/v1/traces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tracepilot-project-id': PROJECT_ID },
      body: JSON.stringify({
        resourceSpans: [{
          resource: { attributes: [{ key: 'service.name', value: { stringValue: SERVICE_NAME } }] },
          scopeSpans: [{
            spans: [{
              traceId: hex(32), spanId: hex(16), name,
              startTimeUnixNano: nowNano, endTimeUnixNano: nowNano,
              status: { code: isError ? 2 : 1 },
              attributes: message ? [{ key: 'exception.message', value: { stringValue: message } }] : [],
            }]
          }]
        }]
      }),
      keepalive: true,
    }).catch(() => {});
  };
  sendSpan('page_load ' + window.location.pathname);
  postRum([{ type: 'page_view', url: window.location.pathname, timestamp: Date.now() }]);
  window.addEventListener('error', (e) => sendSpan('window.error', true, e.message));
  window.addEventListener('unhandledrejection', (e) => sendSpan('unhandledrejection', true, String(e.reason || 'Rejection')));
}
`;
    await addBlob(helperPath, helperCode);

    const entryFileObj = await github.getFileContent(repoOwner, repoName, svc.entryFile, branch).catch(() => null);
    if (entryFileObj) {
      const importRel = `./${stripRoot(svc.targetRoot, helperPath).replace(/^src\//, "").replace(/\.(ts|js)$/, "")}`;
      const prompt = `Import \`initBrowserTelemetry\` from '${importRel}' and call \`initBrowserTelemetry();\` cleanly inside this ${framework} entry file.
Original (${svc.entryFile}):
\`\`\`
${entryFileObj.content}
\`\`\`
Return ONLY the raw modified file content.`;
      const res = await model.generateContent(prompt);
      const updated = extractCodeBlock(res.response.text());
      if (updated && updated !== entryFileObj.content) {
        await addBlob(svc.entryFile, updated);
      }
    }
    return { treeEntries, modifiedFiles };
  }

  // 4. Static HTML / Astro / SvelteKit HTML shell fallback
  if (["static-html", "astro", "sveltekit", "nuxt", "remix"].includes(framework)) {
    const htmlCandidate =
      svc.entryFile?.endsWith(".html") || svc.entryFile?.endsWith(".astro")
        ? svc.entryFile
        : getPath(framework === "sveltekit" ? "src/app.html" : "index.html");
    const htmlObj = await github.getFileContent(repoOwner, repoName, htmlCandidate, branch).catch(() => null);
    if (htmlObj) {
      const snippet = `<script>
(function(){var p='${projectId}',u='${ingestorBase}',s='${serviceName}';
var h=function(n){return Array.from({length:n},function(){return Math.floor(Math.random()*16).toString(16)}).join('')};
var t=String(Date.now()*1000000);
fetch(u+'/v1/traces',{method:'POST',headers:{'Content-Type':'application/json','x-tracepilot-project-id':p},body:JSON.stringify({resourceSpans:[{resource:{attributes:[{key:'service.name',value:{stringValue:s}}]},scopeSpans:[{spans:[{traceId:h(32),spanId:h(16),name:'page_load '+location.pathname,startTimeUnixNano:t,endTimeUnixNano:t,status:{code:1}}]}]}]}),keepalive:true}).catch(function(){});
fetch(u+'/v1/rum',{method:'POST',headers:{'Content-Type':'application/json','x-tracepilot-project-id':p},body:JSON.stringify({sessionId:h(16),url:location.href,events:[{type:'page_view',timestamp:Date.now()}]}),keepalive:true}).catch(function(){});
})();
</script>`;
      const prompt = `Inject this lightweight browser telemetry snippet just before </head> in ${htmlCandidate}.
Snippet:
${snippet}

Original:
\`\`\`
${htmlObj.content}
\`\`\`
Return ONLY the raw modified file content.`;
      const res = await model.generateContent(prompt);
      const updated = extractCodeBlock(res.response.text());
      if (updated && updated !== htmlObj.content) {
        await addBlob(htmlCandidate, updated);
      }
      return { treeEntries, modifiedFiles };
    }
  }

  // 5. Standard Entry-File Injection: React SPA, Backend Node, Python, Go
  const entryPath = svc.entryFile;
  if (!entryPath) return { treeEntries, modifiedFiles };

  const entryFile = await github.getFileContent(repoOwner, repoName, entryPath, branch).catch(() => null);
  if (!entryFile) return { treeEntries, modifiedFiles };

  let aiPrompt = "";
  if (framework === "react") {
    aiPrompt = `You are an expert React developer.
Wrap the root application component with TracePilotProvider in ${entryPath}.

Original File:
\`\`\`
${entryFile.content}
\`\`\`

Task:
1. Import TracePilotProvider: \`import { TracePilotProvider } from '@swapnil454/tracepilot/react';\`
2. Wrap the <App /> (or root component) cleanly with:
\`<TracePilotProvider token="${projectId}" serviceName="${serviceName}" ingestorUrl="${ingestorBase}/v1/traces" rumUrl="${ingestorBase}/v1/rum" enableSessionReplay>
  <App />
</TracePilotProvider>\`
CRITICAL: Preserve token, ingestorUrl, and rumUrl props verbatim. If TracePilotProvider or @swapnil454/tracepilot already exists, update its props/config in-place cleanly without double-wrapping. Return ONLY raw modified code (no markdown fences).`;
  } else if (BACKEND_NODE_FAMILY.has(framework)) {
    const usesEsmHint =
      svc.isESM || /^\s*import\s+/m.test(entryFile.content) || entryPath.endsWith(".ts");
    const sdkImport =
      framework === "express"
        ? usesEsmHint
          ? `import { initExpressObservability } from '@swapnil454/tracepilot/express';\ninitExpressObservability();`
          : `const { initExpressObservability } = require('@swapnil454/tracepilot/express');\ninitExpressObservability();`
        : usesEsmHint
          ? `import { initTracer, setupGlobalErrorCapture } from '@swapnil454/tracepilot';\ninitTracer();\nsetupGlobalErrorCapture();`
          : `const { initTracer, setupGlobalErrorCapture } = require('@swapnil454/tracepilot');\ninitTracer();\nsetupGlobalErrorCapture();`;

    aiPrompt = `You are an expert Node.js/TypeScript backend developer (${framework}).
Inject TracePilot OpenTelemetry SDK initialization BEFORE framework/app creation in ${entryPath}.

Original File:
\`\`\`
${entryFile.content}
\`\`\`

Task:
1. Ensure these environment assignments execute BEFORE initializing the tracer/server:
\`\`\`javascript
process.env.TRACEPILOT_PROJECT_ID = process.env.TRACEPILOT_PROJECT_ID || '${projectId}';
process.env.TRACEPILOT_TOKEN = process.env.TRACEPILOT_TOKEN || '${signedToken}';
process.env.TRACEPILOT_SERVICE_NAME = process.env.TRACEPILOT_SERVICE_NAME || '${serviceName}';
process.env.TRACEPILOT_INGESTOR_URL = process.env.TRACEPILOT_INGESTOR_URL || '${ingestorBase}';
process.env.TRACEPILOT_ENVIRONMENT = process.env.TRACEPILOT_ENVIRONMENT || 'production';
\`\`\`
2. Initialize the SDK using the matching module style (${usesEsmHint ? "ES Module import" : "CommonJS require"}):
\`\`\`javascript
${sdkImport}
\`\`\`
3. Keep all existing routes, imports, exports, and middleware intact. If TRACEPILOT_* env vars or SDK initialization already exist, update them cleanly in-place without duplicating.
CRITICAL: Return ONLY the raw modified file content (no markdown fences).`;
  } else if (PYTHON_FAMILY.has(framework)) {
    aiPrompt = `You are an expert Python (${framework}) developer.
Instrument this Python service using standard OpenTelemetry packages so traces flow directly to DeployAI Ingestor (${ingestorBase}/v1/traces).

Original File (${entryPath}):
\`\`\`python
${entryFile.content}
\`\`\`

Task:
1. Configure OpenTelemetry TracerProvider with OTLPSpanExporter:
\`\`\`python
import os
from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
from opentelemetry.instrumentation.requests import RequestsInstrumentor

_tp_resource = Resource.create({"service.name": os.getenv("TRACEPILOT_SERVICE_NAME", "${serviceName}")})
_tp_provider = TracerProvider(resource=_tp_resource)
_tp_provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(
    endpoint=os.getenv("TRACEPILOT_INGESTOR_URL", "${ingestorBase}").rstrip("/") + "/v1/traces",
    headers={"x-tracepilot-project-id": os.getenv("TRACEPILOT_PROJECT_ID", "${projectId}")},
)))
trace.set_tracer_provider(_tp_provider)
RequestsInstrumentor().instrument()
\`\`\`
2. Framework instrumentation:
- If FastAPI (\`app = FastAPI(...)\`), add \`from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor\` and call \`FastAPIInstrumentor.instrument_app(app)\` right after \`app\` is created.
- If Flask (\`app = Flask(...)\`), add \`from opentelemetry.instrumentation.flask import FlaskInstrumentor\` and call \`FlaskInstrumentor().instrument_app(app)\` right after \`app\` is created.
- If Django, call \`from opentelemetry.instrumentation.django import DjangoInstrumentor; DjangoInstrumentor().instrument()\`.
3. If OpenTelemetry setup already exists in the file, update its endpoint/headers cleanly in-place without duplicating.
CRITICAL: Return ONLY the raw modified Python code (no markdown fences).`;
  } else if (GO_FAMILY.has(framework)) {
    aiPrompt = `You are an expert Go (${framework}) developer.
Instrument this Go application using standard OpenTelemetry OTLP HTTP exporter pointing to DeployAI Ingestor (${ingestorBase}/v1/traces).

Original File (${entryPath}):
\`\`\`go
${entryFile.content}
\`\`\`

Task:
1. Import \`go.opentelemetry.io/otel\`, \`go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracehttp\`, \`go.opentelemetry.io/otel/sdk/resource\`, \`sdktrace "go.opentelemetry.io/otel/sdk/trace"\`, \`semconv "go.opentelemetry.io/otel/semconv/v1.21.0"\` (and \`net/http\` / \`context\` as needed).
2. Add an \`initTelemetry(ctx context.Context) func(context.Context) error\` helper using:
   - \`otlptracehttp.WithEndpointURL("${ingestorBase}/v1/traces")\`
   - \`otlptracehttp.WithHeaders(map[string]string{"x-tracepilot-project-id": "${projectId}"})\`
   - Resource with \`semconv.ServiceName("${serviceName}")\`
   - \`otel.SetTracerProvider(tp)\`
3. In \`main()\`, call \`shutdownTelemetry := initTelemetry(context.Background())\` and \`defer shutdownTelemetry(context.Background())\`.
4. If OpenTelemetry initialization already exists, update its endpoint/headers cleanly in-place without duplicating. Ensure valid, compilable Go syntax. Return ONLY raw Go code (no markdown fences).`;
  }

  if (aiPrompt) {
    const result = await model.generateContent(aiPrompt);
    if (userId) {
      trackAiUsage(userId, project._id, "auto_pr_fix").catch(() => {});
    }
    const newContent = extractCodeBlock(result.response.text());
    if (newContent && newContent !== entryFile.content) {
      await addBlob(entryPath, newContent);
    }
  }

  return { treeEntries, modifiedFiles };
}
