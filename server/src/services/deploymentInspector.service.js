import net from "node:net";
import puppeteer from "puppeteer";
import ConnectedAccount from "../models/ConnectedAccount.js";
import User from "../models/User.js";
import { decryptSecret } from "../utils/encryption.js";
import { GitHubService } from "./providers/github.service.js";
import {
  getVercelToken,
  getVercelDeployment,
  getVercelDeploymentFiles,
  getVercelDeploymentFileContent,
} from "./providers/vercel.service.js";
import {
  getNetlifyToken,
  getNetlifyDeploy,
  listNetlifyDeployFiles,
  listNetlifyDeployFunctions,
  getNetlifyDeployFile,
} from "./providers/netlify.service.js";
import { getRenderToken, getRenderService } from "./providers/render.service.js";
import { BoundedCache } from "../utils/BoundedCache.js";

const MAX_FILE_BYTES = 1024 * 1024; // 1 MB text viewer cap
const MAX_HTML_BYTES = 1536 * 1024; // 1.5 MB Open Graph HTML cap
const ogCache = new BoundedCache(200);
let activePuppeteerCount = 0;
const MAX_CONCURRENT_PUPPETEER = 2;

const LANGUAGE_MAP = {
  ts: "typescript",
  tsx: "tsx",
  js: "javascript",
  jsx: "jsx",
  mjs: "javascript",
  cjs: "javascript",
  json: "json",
  md: "markdown",
  mdx: "markdown",
  css: "css",
  scss: "scss",
  html: "html",
  htm: "html",
  yml: "yaml",
  yaml: "yaml",
  toml: "toml",
  py: "python",
  go: "go",
  rs: "rust",
  sh: "bash",
  env: "dotenv",
  sql: "sql",
  svg: "xml",
  xml: "xml",
  txt: "text",
};

const ASSET_EXTENSION_CATEGORY = {
  js: "script",
  mjs: "script",
  cjs: "script",
  css: "style",
  scss: "style",
  png: "media",
  jpg: "media",
  jpeg: "media",
  webp: "media",
  gif: "media",
  svg: "media",
  ico: "media",
  avif: "media",
  mp4: "media",
  webm: "media",
  woff: "font",
  woff2: "font",
  ttf: "font",
  otf: "font",
  eot: "font",
  html: "document",
  htm: "document",
  json: "other",
  txt: "other",
  xml: "other",
  map: "other",
};

export function inferLanguageFromPath(filePath = "") {
  const name = String(filePath).split("/").pop() || "";
  if (name === "Dockerfile") return "dockerfile";
  if (name.startsWith(".env")) return "dotenv";
  const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  return LANGUAGE_MAP[ext] || "text";
}

function classifyAssetCategory(filePath = "") {
  const ext = filePath.includes(".") ? filePath.split(".").pop().toLowerCase() : "";
  return ASSET_EXTENSION_CATEGORY[ext] || "other";
}

function ensureHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function isPrivateOrLoopbackHost(hostname) {
  if (!hostname) return true;
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower.endsWith(".local") || lower.endsWith(".internal")) {
    return true;
  }
  const ipType = net.isIP(lower);
  if (ipType === 4) {
    const parts = lower.split(".").map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 0) return true;
  }
  if (ipType === 6) {
    if (lower === "::1" || lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80")) {
      return true;
    }
  }
  return false;
}

export async function getUserGithubToken(userId) {
  try {
    const connected = await ConnectedAccount.findOne({
      userId,
      provider: "github",
      status: "connected",
    });
    if (connected?.accessTokenEncrypted) {
      return decryptSecret(connected.accessTokenEncrypted);
    }
    if (connected?.accessToken) {
      return connected.accessToken;
    }
    const user = await User.findById(userId);
    if (user?.githubAccessTokenEncrypted) {
      return decryptSecret(user.githubAccessTokenEncrypted);
    }
  } catch (err) {
    console.warn("GitHub token lookup failed:", err.message);
  }
  return null;
}

export function resolveRepoContext(deployment) {
  const project = deployment.projectId && typeof deployment.projectId === "object" ? deployment.projectId : {};
  const fullName = deployment.source?.repoFullName || project.repoFullName || "";
  let owner = deployment.source?.repoOwner || project.repoOwner || "";
  let name = deployment.source?.repoName || project.repoName || "";

  if ((!owner || !name) && fullName.includes("/")) {
    const [o, n] = fullName.split("/");
    owner = owner || o;
    name = name || n;
  }

  return {
    owner,
    name,
    fullName: owner && name ? `${owner}/${name}` : fullName,
    branch: deployment.source?.branch || project.defaultBranch || "main",
    commitSha: deployment.source?.commitSha || null,
    commitMessage: deployment.source?.commitMessage || null,
    rootDirectory: (deployment.source?.rootDirectory || "").replace(/^\/+|\/+$/g, ""),
  };
}

export function resolveLiveFrontendUrl(deployment) {
  const candidates = [
    deployment.domainSnapshot?.frontendPrimaryDomain,
    deployment.finalSummary?.frontendUrl,
    deployment.finalSummary?.providerFrontendUrl,
    deployment.deploymentUrl,
    deployment.previewUrl,
    deployment.providerUrl,
  ];
  for (const c of candidates) {
    const normalized = ensureHttpsUrl(c);
    if (normalized) return normalized;
  }
  return null;
}

export function resolveLiveBackendUrl(deployment) {
  const candidates = [
    deployment.domainSnapshot?.backendPrimaryDomain,
    deployment.finalSummary?.backendUrl,
    deployment.finalSummary?.providerBackendUrl,
  ];
  for (const c of candidates) {
    const normalized = ensureHttpsUrl(c);
    if (normalized) return normalized;
  }
  if (deployment.type === "backend") {
    return ensureHttpsUrl(deployment.deploymentUrl || deployment.providerUrl);
  }
  return null;
}

function getVercelIdOrHost(deployment) {
  if (deployment.providerDeploymentId) return deployment.providerDeploymentId;
  const candidate = deployment.deploymentUrl || deployment.finalSummary?.providerFrontendUrl || deployment.providerUrl;
  if (candidate && candidate.includes(".vercel.app")) {
    return candidate.replace(/^https?:\/\//i, "").split("/")[0];
  }
  return null;
}

function walkVercelFileTree(nodes, prefix = "", acc = []) {
  if (!Array.isArray(nodes)) return acc;
  for (const node of nodes) {
    const nextPath = prefix ? `${prefix}/${node.name}` : node.name;
    if (node.type === "directory") {
      acc.push({
        path: nextPath,
        type: "directory",
        size: 0,
        fileId: node.uid || null,
      });
      if (Array.isArray(node.children)) {
        walkVercelFileTree(node.children, nextPath, acc);
      }
    } else {
      acc.push({
        path: nextPath,
        type: node.type === "lambda" ? "lambda" : "file",
        size: typeof node.size === "number" ? node.size : 0,
        fileId: node.uid || null,
        contentType: node.contentType || null,
      });
    }
  }
  return acc;
}

function inferResourcesFromRepoEntries(entries, rootDirectory, regionHint, runtimeHint) {
  const functions = [];
  const staticAssets = [];
  const seenFuncPaths = new Set();

  const normalizedRoot = rootDirectory ? `${rootDirectory}/` : "";
  const relEntries = entries
    .filter((e) => e.type === "file")
    .map((e) => ({
      ...e,
      relPath: normalizedRoot && e.path.startsWith(normalizedRoot)
        ? e.path.slice(normalizedRoot.length)
        : e.path,
    }));

  // Detect Next.js App Router, Pages Router, Vercel /api, Netlify functions
  for (const entry of relEntries) {
    const p = entry.relPath;
    if (
      /^(src\/)?app\/.*\/(page|route)\.(tsx|ts|jsx|js)$/.test(p) ||
      /^(src\/)?app\/(page|route|not-found|global-error)\.(tsx|ts|jsx|js)$/.test(p)
    ) {
      let routePath = p
        .replace(/^(src\/)?app/, "")
        .replace(/\/(page|route)\.(tsx|ts|jsx|js)$/, "")
        .replace(/\/\(.*?\)/g, "");
      if (p.includes("global-error")) routePath = "/_global-error";
      else if (p.includes("not-found")) routePath = "/_not-found";
      else if (!routePath) routePath = "/";

      if (!seenFuncPaths.has(routePath)) {
        seenFuncPaths.add(routePath);
        functions.push({
          id: entry.sha || routePath,
          type: p.endsWith("route.ts") || p.endsWith("route.js") ? "serverless" : "static-isr",
          path: routePath,
          regions: regionHint,
          runtime: runtimeHint || "Node.js 20.x",
          sizeBytes: entry.size || null,
          maxDuration: 60,
          memory: null,
          entrypoint: p,
        });
      }
    } else if (/^(src\/)?pages\/(?!_app\.|_document\.).*\.(tsx|ts|jsx|js)$/.test(p)) {
      let routePath = "/" + p
        .replace(/^(src\/)?pages\//, "")
        .replace(/\.(tsx|ts|jsx|js)$/, "")
        .replace(/\/index$/, "")
        .replace(/^index$/, "");
      routePath = routePath.replace(/^\/+/, "/") || "/";
      if (!seenFuncPaths.has(routePath)) {
        seenFuncPaths.add(routePath);
        functions.push({
          id: entry.sha || routePath,
          type: p.includes("/api/") ? "serverless" : "static-isr",
          path: routePath,
          regions: regionHint,
          runtime: runtimeHint || "Node.js 20.x",
          sizeBytes: entry.size || null,
          maxDuration: 60,
          memory: null,
          entrypoint: p,
        });
      }
    } else if (/^(api|netlify\/functions|netlify\/edge-functions)\/.*\.(ts|js|mjs|py|go)$/.test(p)) {
      const routePath = "/" + p.replace(/\.(ts|js|mjs|py|go)$/, "");
      if (!seenFuncPaths.has(routePath)) {
        seenFuncPaths.add(routePath);
        functions.push({
          id: entry.sha || routePath,
          type: p.includes("edge-functions") ? "edge" : "serverless",
          path: routePath,
          regions: p.includes("edge-functions") ? ["GLOBAL"] : regionHint,
          runtime: p.endsWith(".py") ? "Python" : p.endsWith(".go") ? "Go" : runtimeHint || "Node.js 20.x",
          sizeBytes: entry.size || null,
          maxDuration: 30,
          memory: null,
          entrypoint: p,
        });
      }
    } else if (/^(src\/)?middleware\.(ts|js)$/.test(p)) {
      if (!seenFuncPaths.has("/_middleware")) {
        seenFuncPaths.add("/_middleware");
        functions.push({
          id: entry.sha || "/_middleware",
          type: "edge",
          path: "/_middleware",
          regions: ["GLOBAL"],
          runtime: "Edge Runtime",
          sizeBytes: entry.size || null,
          maxDuration: 30,
          memory: 128,
          entrypoint: p,
        });
      }
    } else if (
      /^(public|static|assets|dist|build)\//.test(p) ||
      p === "index.html" ||
      /\.(png|jpg|jpeg|webp|svg|ico|woff2|woff|css|mp4|html)$/i.test(p)
    ) {
      staticAssets.push({
        path: p.startsWith("public/") ? "/" + p.slice("public/".length) : "/" + p,
        type: classifyAssetCategory(p).toUpperCase(),
        category: classifyAssetCategory(p),
        sizeBytes: typeof entry.size === "number" ? entry.size : null,
        sha: entry.sha || null,
      });
    }
  }

  // Sort alphabetically for crisp display
  functions.sort((a, b) => a.path.localeCompare(b.path));
  staticAssets.sort((a, b) => a.path.localeCompare(b.path));
  return { functions, staticAssets };
}

export async function fetchDeploymentResources(deployment, userId) {
  const repoCtx = resolveRepoContext(deployment);
  const functions = [];
  const staticAssets = [];
  const routes = [];
  const backendServices = [];
  const notes = [];

  let dataSource = "snapshot";
  let primaryRegions = ["IAD1"];
  let defaultRuntime = "Node.js 20.x";

  // 1. Vercel inspection
  const vercelIdOrHost = getVercelIdOrHost(deployment);
  if ((deployment.platform === "vercel" || deployment.platform === "multiple" || vercelIdOrHost) && vercelIdOrHost) {
    try {
      const token = await getVercelToken(userId);
      const vercelDep = await getVercelDeployment(token, vercelIdOrHost);
      dataSource = "vercel-api";

      if (Array.isArray(vercelDep.regions) && vercelDep.regions.length > 0) {
        primaryRegions = vercelDep.regions.map((r) => String(r).toUpperCase());
      }
      if (vercelDep.projectSettings?.nodeVersion) {
        defaultRuntime = `Node.js ${vercelDep.projectSettings.nodeVersion}`;
      }

      // Configured functions map on deployment metadata
      if (vercelDep.functions && typeof vercelDep.functions === "object") {
        for (const [fnPath, meta] of Object.entries(vercelDep.functions)) {
          functions.push({
            id: `fn-${fnPath}`,
            type: meta?.runtime?.includes("edge") ? "edge" : "serverless",
            path: fnPath.startsWith("/") ? fnPath : `/${fnPath}`,
            regions: primaryRegions,
            runtime: meta?.runtime || defaultRuntime,
            sizeBytes: null,
            maxDuration: meta?.maxDuration || 300,
            memory: meta?.memory || 1024,
            entrypoint: fnPath,
          });
        }
      }

      // Routes & rewrites from Vercel deployment output
      if (Array.isArray(vercelDep.routes)) {
        for (const rt of vercelDep.routes) {
          if (rt.handle) continue;
          if (rt.src || rt.dest) {
            routes.push({
              src: rt.src || "*",
              dest: rt.dest || (rt.headers ? "(headers)" : "—"),
              status: rt.status || null,
              type: rt.status >= 300 && rt.status < 400 ? "redirect" : rt.headers ? "header" : "rewrite",
            });
          }
        }
      }

      // Try Vercel v6 Deployment Files tree (available for CLI/file deployments; often 403/empty on Git links)
      const actualId = vercelDep.id || vercelDep.uid || vercelIdOrHost;
      try {
        const treeNodes = await getVercelDeploymentFiles(token, actualId);
        const flatNodes = walkVercelFileTree(treeNodes);
        for (const node of flatNodes) {
          if (node.type === "directory") continue;
          if (node.type === "lambda" || node.path.includes(".vercel/output/functions/") || /^api\//.test(node.path)) {
            const cleanRoute = "/" + node.path
              .replace(/^.*\/functions\//, "")
              .replace(/\.func\/.*$/, "")
              .replace(/\.func$/, "");
            if (!functions.some((f) => f.path === cleanRoute)) {
              functions.push({
                id: node.fileId || node.path,
                type: "serverless",
                path: cleanRoute || "/",
                regions: primaryRegions,
                runtime: defaultRuntime,
                sizeBytes: node.size || null,
                maxDuration: 300,
                memory: null,
                entrypoint: node.path,
              });
            }
          } else {
            staticAssets.push({
              path: node.path.startsWith("/") ? node.path : `/${node.path}`,
              type: classifyAssetCategory(node.path).toUpperCase(),
              category: classifyAssetCategory(node.path),
              sizeBytes: node.size || null,
              sha: node.fileId || null,
            });
          }
        }
      } catch (filesErr) {
        notes.push(`Vercel build output file tree unavailable (${filesErr.message}); enriching from Vercel deployment metadata and Git commit tree.`);
      }
    } catch (vercelErr) {
      notes.push(`Vercel deployment metadata notice: ${vercelErr.message}`);
    }
  }

  // 2. Netlify inspection
  if (deployment.platform === "netlify" && deployment.providerDeploymentId) {
    try {
      const token = await getNetlifyToken(userId);
      const [deployInfo, deployFiles, deployFns] = await Promise.allSettled([
        getNetlifyDeploy(token, deployment.providerDeploymentId),
        listNetlifyDeployFiles(token, deployment.providerDeploymentId),
        listNetlifyDeployFunctions(token, deployment.providerDeploymentId),
      ]);
      dataSource = "netlify-api";
      primaryRegions = ["GLOBAL CDN"];
      defaultRuntime = "Node.js / Deno Edge";

      if (deployFns.status === "fulfilled" && Array.isArray(deployFns.value)) {
        for (const fn of deployFns.value) {
          const fnName = typeof fn === "string" ? fn : fn.n || fn.name || fn.path || "function";
          functions.push({
            id: typeof fn === "object" ? fn.id || fn.sha || fnName : fnName,
            type: "serverless",
            path: `/.netlify/functions/${fnName}`,
            regions: ["US-EAST / CDN"],
            runtime: typeof fn === "object" ? fn.runtime || "Node.js 20.x" : "Node.js 20.x",
            sizeBytes: typeof fn === "object" ? fn.size || null : null,
            maxDuration: 26,
            memory: 1024,
            entrypoint: fnName,
          });
        }
      }

      if (deployFiles.status === "fulfilled" && Array.isArray(deployFiles.value)) {
        for (const f of deployFiles.value) {
          const p = f.path || f.id || "";
          staticAssets.push({
            path: p.startsWith("/") ? p : `/${p}`,
            type: (f.mime_type || classifyAssetCategory(p)).toUpperCase(),
            category: classifyAssetCategory(p),
            sizeBytes: typeof f.size === "number" ? f.size : null,
            sha: f.sha || null,
          });
        }
      }

      if (deployInfo.status === "fulfilled" && deployInfo.value?.summary?.messages) {
        for (const msg of deployInfo.value.summary.messages) {
          if (msg.title) notes.push(`${msg.type || "info"}: ${msg.title}`);
        }
      }
    } catch (netlifyErr) {
      notes.push(`Netlify inspection notice: ${netlifyErr.message}`);
    }
  }

  // 3. Backend / Fullstack Service Runtime (Render / Railway / snapshot)
  if (deployment.type === "backend" || deployment.type === "full" || deployment.platform === "render" || deployment.platform === "railway") {
    let renderMeta = null;
    if ((deployment.platform === "render" || deployment.platform === "multiple") && deployment.providerServiceId) {
      try {
        const rToken = await getRenderToken(userId);
        renderMeta = await getRenderService(rToken, deployment.providerServiceId);
      } catch (renderErr) {
        notes.push(`Render metadata unavailable: ${renderErr.message}`);
      }
    }

    const serviceDetails = renderMeta?.serviceDetails || {};
    backendServices.push({
      name: renderMeta?.name || deployment.serviceName || `${repoCtx.name || "backend"}-service`,
      platform: deployment.platform === "multiple" ? "render" : deployment.platform,
      status: deployment.status,
      runtime: serviceDetails.runtime || serviceDetails.env || (deployment.configSnapshot?.startCommand ? "Node.js / Container" : "Managed Runtime"),
      region: (serviceDetails.region || "oregon").toUpperCase(),
      plan: serviceDetails.plan || "Standard",
      buildCommand: deployment.configSnapshot?.buildCommand || serviceDetails.envSpecificDetails?.buildCommand || "—",
      startCommand: deployment.configSnapshot?.startCommand || serviceDetails.envSpecificDetails?.startCommand || "—",
      url: resolveLiveBackendUrl(deployment) || renderMeta?.serviceDetails?.url || null,
    });
  }

  // 4. Git commit tree enrichment when Vercel/Netlify didn't populate granular functions or static assets
  if ((functions.length === 0 || staticAssets.length === 0) && repoCtx.owner && repoCtx.name) {
    const githubToken = await getUserGithubToken(userId);
    if (githubToken) {
      try {
        const gh = new GitHubService(githubToken);
        const ref = repoCtx.commitSha || repoCtx.branch || "main";
        const treeData = await gh.getRawRepoTree(repoCtx.owner, repoCtx.name, ref);
        const inferred = inferResourcesFromRepoEntries(
          treeData.entries,
          repoCtx.rootDirectory,
          primaryRegions,
          defaultRuntime
        );

        if (functions.length === 0 && inferred.functions.length > 0) {
          functions.push(...inferred.functions);
          if (dataSource === "snapshot") dataSource = "git-repository";
        }
        if (staticAssets.length === 0 && inferred.staticAssets.length > 0) {
          staticAssets.push(...inferred.staticAssets);
          if (dataSource === "snapshot") dataSource = "git-repository";
        }

        // Also inspect vercel.json or netlify.toml for explicit rewrites/redirects/functions if routes empty
        if (routes.length === 0) {
          const vercelJsonPath = repoCtx.rootDirectory ? `${repoCtx.rootDirectory}/vercel.json` : "vercel.json";
          const vFile = await gh.getFileContent(repoCtx.owner, repoCtx.name, vercelJsonPath, ref);
          if (vFile?.content) {
            try {
              const parsed = JSON.parse(vFile.content);
              if (Array.isArray(parsed.rewrites)) {
                parsed.rewrites.forEach((r) =>
                  routes.push({ src: r.source, dest: r.destination, status: null, type: "rewrite" })
                );
              }
              if (Array.isArray(parsed.redirects)) {
                parsed.redirects.forEach((r) =>
                  routes.push({ src: r.source, dest: r.destination, status: r.permanent ? 308 : 307, type: "redirect" })
                );
              }
              if (Array.isArray(parsed.headers)) {
                parsed.headers.forEach((h) =>
                  routes.push({ src: h.source, dest: `${(h.headers || []).length} header(s)`, status: null, type: "header" })
                );
              }
            } catch {
              // ignore invalid vercel.json
            }
          }
        }
      } catch (ghErr) {
        notes.push(`Git tree fallback notice: ${ghErr.message}`);
      }
    }
  }

  const totalSizeBytes = [...functions, ...staticAssets].reduce(
    (sum, item) => sum + (typeof item.sizeBytes === "number" ? item.sizeBytes : 0),
    0
  );

  return {
    platform: deployment.platform,
    dataSource,
    summary: {
      functionsCount: functions.length,
      staticAssetsCount: staticAssets.length,
      routesCount: routes.length,
      backendServicesCount: backendServices.length,
      totalSizeBytes,
      regions: primaryRegions,
      runtime: defaultRuntime,
    },
    functions,
    staticAssets,
    routes,
    backendServices,
    notes,
  };
}

export async function fetchDeploymentSourceTree(deployment, userId, requestedMode = "git") {
  const repoCtx = resolveRepoContext(deployment);

  if (requestedMode === "output") {
    // Provider Build Output tree
    const vercelIdOrHost = getVercelIdOrHost(deployment);
    if ((deployment.platform === "vercel" || deployment.platform === "multiple") && vercelIdOrHost) {
      try {
        const token = await getVercelToken(userId);
        const vercelDep = await getVercelDeployment(token, vercelIdOrHost);
        const actualId = vercelDep.id || vercelDep.uid || vercelIdOrHost;
        const treeNodes = await getVercelDeploymentFiles(token, actualId);
        const entries = walkVercelFileTree(treeNodes);
        if (entries.length === 0) {
          return {
            mode: "output",
            available: false,
            reason: "Vercel does not expose build output source files for Git-integrated deployments unless uploaded via CLI.",
            entries: [],
            meta: { platform: "vercel", commitSha: repoCtx.commitSha, branch: repoCtx.branch },
          };
        }
        return {
          mode: "output",
          available: true,
          entries,
          meta: {
            platform: "vercel",
            deploymentId: actualId,
            totalFiles: entries.filter((e) => e.type !== "directory").length,
            totalBytes: entries.reduce((s, e) => s + (e.size || 0), 0),
          },
        };
      } catch (err) {
        return {
          mode: "output",
          available: false,
          reason: `Vercel build output tree could not be retrieved (${err.message}). Switch to Git Source to inspect the exact deployed commit.`,
          entries: [],
          meta: { platform: "vercel", commitSha: repoCtx.commitSha, branch: repoCtx.branch },
        };
      }
    }

    if (deployment.platform === "netlify" && deployment.providerDeploymentId) {
      try {
        const token = await getNetlifyToken(userId);
        const files = await listNetlifyDeployFiles(token, deployment.providerDeploymentId);
        const entries = Array.isArray(files)
          ? files.map((f) => ({
              path: String(f.path || f.id || "").replace(/^\/+/, ""),
              type: "file",
              size: typeof f.size === "number" ? f.size : 0,
              fileId: f.sha || f.id || f.path,
            }))
          : [];
        return {
          mode: "output",
          available: entries.length > 0,
          reason: entries.length === 0 ? "No Netlify output files listed for this deploy." : null,
          entries,
          meta: {
            platform: "netlify",
            deploymentId: deployment.providerDeploymentId,
            totalFiles: entries.length,
            totalBytes: entries.reduce((s, e) => s + (e.size || 0), 0),
          },
        };
      } catch (err) {
        return {
          mode: "output",
          available: false,
          reason: `Netlify build output could not be retrieved (${err.message}).`,
          entries: [],
          meta: { platform: "netlify" },
        };
      }
    }

    return {
      mode: "output",
      available: false,
      reason: `Build output file browsing is not exposed by ${deployment.platform}. Use Git Source to inspect exact repository code.`,
      entries: [],
      meta: { platform: deployment.platform },
    };
  }

  // Default: Git Source at exact commitSha / branch
  if (!repoCtx.owner || !repoCtx.name) {
    return {
      mode: "git",
      available: false,
      reason: "No GitHub repository linked to this deployment.",
      entries: [],
      meta: {},
    };
  }

  const githubToken = await getUserGithubToken(userId);
  if (!githubToken) {
    return {
      mode: "git",
      available: false,
      reason: "GitHub account is not connected. Connect GitHub in Settings to inspect repository files.",
      entries: [],
      meta: repoCtx,
    };
  }

  const gh = new GitHubService(githubToken);
  const ref = repoCtx.commitSha || repoCtx.branch || "main";
  const treeData = await gh.getRawRepoTree(repoCtx.owner, repoCtx.name, ref);

  return {
    mode: "git",
    available: true,
    entries: treeData.entries,
    truncated: treeData.truncated,
    meta: {
      repoFullName: repoCtx.fullName,
      branch: repoCtx.branch,
      commitSha: repoCtx.commitSha || treeData.sha,
      commitMessage: repoCtx.commitMessage,
      rootDirectory: repoCtx.rootDirectory,
      totalFiles: treeData.entries.filter((e) => e.type === "file").length,
      totalBytes: treeData.entries.reduce((s, e) => s + (e.size || 0), 0),
      githubUrl: `https://github.com/${repoCtx.fullName}/tree/${encodeURIComponent(repoCtx.commitSha || repoCtx.branch)}`,
    },
  };
}

export async function fetchDeploymentSourceFile(deployment, userId, { mode = "git", path, fileId }) {
  if (!path && !fileId) {
    throw new Error("File path or fileId is required.");
  }

  if (mode === "output") {
    if ((deployment.platform === "vercel" || deployment.platform === "multiple") && fileId) {
      const token = await getVercelToken(userId);
      const idOrHost = getVercelIdOrHost(deployment);
      const vercelDep = await getVercelDeployment(token, idOrHost);
      const actualId = vercelDep.id || vercelDep.uid || idOrHost;
      const content = await getVercelDeploymentFileContent(token, actualId, fileId, path || "");
      const size = Buffer.byteLength(content, "utf8");
      const truncated = size > MAX_FILE_BYTES;
      return {
        path: path || fileId,
        mode: "output",
        language: inferLanguageFromPath(path || ""),
        size,
        isBinary: false,
        truncated,
        content: truncated ? content.slice(0, MAX_FILE_BYTES) : content,
      };
    }

    if (deployment.platform === "netlify" && deployment.providerDeploymentId && path) {
      const token = await getNetlifyToken(userId);
      const content = await getNetlifyDeployFile(token, deployment.providerDeploymentId, path);
      const size = Buffer.byteLength(content, "utf8");
      const truncated = size > MAX_FILE_BYTES;
      return {
        path,
        mode: "output",
        language: inferLanguageFromPath(path),
        size,
        isBinary: false,
        truncated,
        content: truncated ? content.slice(0, MAX_FILE_BYTES) : content,
      };
    }

    throw new Error("Build output file retrieval is not supported for this deployment.");
  }

  // Git Source
  const repoCtx = resolveRepoContext(deployment);
  const githubToken = await getUserGithubToken(userId);
  if (!githubToken || !repoCtx.owner || !repoCtx.name) {
    throw new Error("GitHub repository or token unavailable.");
  }

  const gh = new GitHubService(githubToken);
  const ref = repoCtx.commitSha || repoCtx.branch || "main";
  const fileMeta = await gh.getFileContentMeta(repoCtx.owner, repoCtx.name, path, ref);
  if (!fileMeta) {
    throw new Error("File not found at this commit.");
  }

  const truncated = fileMeta.content ? Buffer.byteLength(fileMeta.content, "utf8") > MAX_FILE_BYTES : false;
  return {
    path: fileMeta.path,
    mode: "git",
    language: inferLanguageFromPath(fileMeta.path),
    size: fileMeta.size,
    sha: fileMeta.sha,
    htmlUrl: fileMeta.htmlUrl,
    isBinary: fileMeta.isBinary,
    truncated,
    content: fileMeta.isBinary
      ? null
      : truncated
        ? fileMeta.content.slice(0, MAX_FILE_BYTES)
        : fileMeta.content,
  };
}

function decodeHtmlEntities(str = "") {
  return String(str)
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function parseAttributes(tagStr) {
  const attrs = {};
  const attrRegex = /([a-zA-Z0-9:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match;
  while ((match = attrRegex.exec(tagStr)) !== null) {
    const key = match[1].toLowerCase();
    const val = decodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? "");
    attrs[key] = val;
  }
  return attrs;
}

function resolveMaybeRelativeUrl(maybeUrl, baseUrl) {
  if (!maybeUrl) return null;
  try {
    return new URL(maybeUrl, baseUrl).toString();
  } catch {
    return maybeUrl;
  }
}

function extractMetaFromHtml(html, targetUrl) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const docTitle = titleMatch ? decodeHtmlEntities(titleMatch[1].trim().replace(/\s+/g, " ")) : "";

  const metaTags = [];
  const og = {};
  const twitter = {};
  const standard = {};
  let canonical = null;
  let favicon = null;

  const metaRegex = /<meta\s+[^>]*>/gi;
  let m;
  while ((m = metaRegex.exec(html)) !== null) {
    const attrs = parseAttributes(m[0]);
    const key = (attrs.property || attrs.name || attrs["http-equiv"] || attrs.itemprop || "").toLowerCase().trim();
    const content = attrs.content ?? "";
    if (!key) continue;

    metaTags.push({ key, content, attrType: attrs.property ? "property" : "name" });
    if (key.startsWith("og:")) {
      if (!(key in og)) og[key] = content;
    } else if (key.startsWith("twitter:")) {
      if (!(key in twitter)) twitter[key] = content;
    } else if (!(key in standard)) {
      standard[key] = content;
    }
  }

  const linkRegex = /<link\s+[^>]*>/gi;
  let l;
  while ((l = linkRegex.exec(html)) !== null) {
    const attrs = parseAttributes(l[0]);
    const rel = (attrs.rel || "").toLowerCase();
    if (!attrs.href) continue;
    if (rel === "canonical" && !canonical) {
      canonical = resolveMaybeRelativeUrl(attrs.href, targetUrl);
    } else if ((rel.includes("icon") || rel === "apple-touch-icon") && !favicon) {
      favicon = resolveMaybeRelativeUrl(attrs.href, targetUrl);
    }
  }

  const jsonLdCount = (html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>/gi) || []).length;

  return {
    docTitle,
    og,
    twitter,
    standard,
    canonical,
    favicon: favicon || new URL("/favicon.ico", targetUrl).toString(),
    metaTags,
    jsonLdCount,
  };
}

async function extractMetaWithPuppeteer(targetUrl) {
  if (activePuppeteerCount >= MAX_CONCURRENT_PUPPETEER) {
    throw new Error("CSR metadata inspector busy; retrying SSR tags only.");
  }
  activePuppeteerCount++;
  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    const page = await browser.newPage();
    await page.setUserAgent("Mozilla/5.0 (compatible; DeployraOGInspector/1.0)");
    await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 8000 });
    await page.waitForNetworkIdle({ idleTime: 500, timeout: 3000 }).catch(() => {});
    const renderedHtml = await page.evaluate(() => document.documentElement.outerHTML.slice(0, 1500000));
    return extractMetaFromHtml(renderedHtml, targetUrl);
  } finally {
    await browser.close().catch(() => {});
    activePuppeteerCount = Math.max(0, activePuppeteerCount - 1);
  }
}

async function probeImageUrl(imageUrl) {
  if (!imageUrl) return null;
  try {
    const parsed = new URL(imageUrl);
    if (!["http:", "https:"].includes(parsed.protocol) || isPrivateOrLoopbackHost(parsed.hostname)) {
      return { url: imageUrl, reachable: false, warning: "Image URL points to an unsupported or private host." };
    }

    const res = await fetch(parsed.toString(), {
      method: "HEAD",
      headers: { "User-Agent": "DeployraOGInspector/1.0" },
      signal: AbortSignal.timeout(5000),
    });

    // Some CDNs block HEAD, retry GET with small range if 405
    const finalRes =
      res.status === 405
        ? await fetch(parsed.toString(), {
            method: "GET",
            headers: { "User-Agent": "DeployraOGInspector/1.0", Range: "bytes=0-1023" },
            signal: AbortSignal.timeout(5000),
          })
        : res;

    const contentType = finalRes.headers.get("content-type") || "";
    const contentLengthHeader = finalRes.headers.get("content-length");
    const contentLength = contentLengthHeader ? parseInt(contentLengthHeader, 10) : null;
    const isImageType = contentType.toLowerCase().startsWith("image/");

    return {
      url: parsed.toString(),
      reachable: finalRes.ok && (isImageType || !contentType),
      statusCode: finalRes.status,
      contentType,
      contentLength: Number.isFinite(contentLength) ? contentLength : null,
      warning: !finalRes.ok
        ? `Returned HTTP ${finalRes.status}`
        : !isImageType
          ? `Unexpected MIME type: ${contentType || "unknown"}`
          : contentLength && contentLength > 5 * 1024 * 1024
            ? "Image exceeds 5 MB social crawler limit"
            : null,
    };
  } catch (err) {
    return {
      url: imageUrl,
      reachable: false,
      statusCode: null,
      contentType: null,
      contentLength: null,
      warning: err.message,
    };
  }
}

function escapeHtmlAttr(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function fetchDeploymentOpenGraph(deployment, { path = "/", renderJs = false } = {}) {
  const baseUrl = resolveLiveFrontendUrl(deployment) || resolveLiveBackendUrl(deployment);
  if (!baseUrl) {
    throw new Error("This deployment does not have a reachable live URL yet.");
  }

  const baseObj = new URL(baseUrl);
  if (isPrivateOrLoopbackHost(baseObj.hostname)) {
    throw new Error("Open Graph inspection is restricted on private or loopback hosts.");
  }

  const normalizedPath = String(path || "/").trim().startsWith("/")
    ? String(path || "/").trim()
    : `/${String(path || "").trim()}`;

  // Reject scheme/host injection attempts (e.g. //evil.com)
  if (normalizedPath.startsWith("//")) {
    throw new Error("Invalid relative path.");
  }

  const targetObj = new URL(normalizedPath, baseObj.origin);
  if (targetObj.origin !== baseObj.origin) {
    throw new Error("Path must remain on the deployment origin.");
  }

  const targetUrl = targetObj.toString();
  const cacheKey = `${deployment._id}:${targetUrl}:${renderJs ? "1" : "0"}`;
  const cachedOg = ogCache.get(cacheKey);
  if (cachedOg) {
    return cachedOg;
  }

  const startMs = Date.now();

  const res = await fetch(targetUrl, {
    method: "GET",
    redirect: "follow",
    headers: {
      "User-Agent": "DeployraBot/1.0 (+https://deployra.app; OpenGraph Inspector)",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
    signal: AbortSignal.timeout(10000),
  });

  const finalObj = new URL(res.url || targetUrl);
  if (isPrivateOrLoopbackHost(finalObj.hostname)) {
    throw new Error("Redirect resolved to a restricted host.");
  }

  const contentLength = Number(res.headers.get("content-length") || 0);
  if (contentLength > MAX_HTML_BYTES * 3) {
    throw new Error("Remote page HTML exceeds inspector size limit.");
  }

  const html = (await res.text()).slice(0, MAX_HTML_BYTES);
  let parsed = extractMetaFromHtml(html, finalObj.toString());
  let renderedMode = "ssr-html";

  const hasSocialTags =
    Object.keys(parsed.og).length > 0 || Object.keys(parsed.twitter).length > 0;

  // Fallback to Puppeteer if SPA renders meta tags dynamically or explicitly requested
  if (renderJs || (!hasSocialTags && res.ok && html.includes("<div"))) {
    try {
      const csrParsed = await extractMetaWithPuppeteer(targetUrl);
      if (
        Object.keys(csrParsed.og).length > Object.keys(parsed.og).length ||
        Object.keys(csrParsed.twitter).length > Object.keys(parsed.twitter).length ||
        (csrParsed.docTitle && !parsed.docTitle)
      ) {
        parsed = csrParsed;
        renderedMode = "csr-puppeteer";
      }
    } catch (pupErr) {
      console.warn("OG Puppeteer CSR fallback failed:", pupErr.message);
    }
  }

  const fetchDurationMs = Date.now() - startMs;

  const resolvedTitle = parsed.og["og:title"] || parsed.twitter["twitter:title"] || parsed.docTitle || "";
  const resolvedDescription =
    parsed.og["og:description"] ||
    parsed.twitter["twitter:description"] ||
    parsed.standard["description"] ||
    "";
  const rawOgImage = parsed.og["og:image"] || parsed.og["og:image:secure_url"] || parsed.twitter["twitter:image"] || "";
  const resolvedImageUrl = rawOgImage ? resolveMaybeRelativeUrl(rawOgImage, finalObj.toString()) : null;
  const resolvedSiteName = parsed.og["og:site_name"] || finalObj.hostname;
  const resolvedUrl = parsed.og["og:url"] || parsed.canonical || finalObj.toString();
  const twitterCard = parsed.twitter["twitter:card"] || (resolvedImageUrl ? "summary_large_image" : "summary");

  const imageCheck = resolvedImageUrl ? await probeImageUrl(resolvedImageUrl) : null;

  // Diagnostic checks matching production SEO/OG auditors
  const checks = [
    {
      id: "og_title",
      label: "og:title",
      passed: Boolean(parsed.og["og:title"]),
      severity: parsed.og["og:title"] ? "pass" : "warning",
      detail: parsed.og["og:title"]
        ? `${parsed.og["og:title"].length} chars`
        : resolvedTitle
          ? `Missing og:title (falling back to <title>: "${resolvedTitle.slice(0, 40)}")`
          : "Missing og:title and <title>",
    },
    {
      id: "og_description",
      label: "og:description",
      passed: Boolean(parsed.og["og:description"]),
      severity: parsed.og["og:description"] ? "pass" : "warning",
      detail: parsed.og["og:description"]
        ? `${parsed.og["og:description"].length} chars`
        : resolvedDescription
          ? "Missing og:description (using meta description fallback)"
          : "Missing description for social snippets",
    },
    {
      id: "og_image",
      label: "og:image",
      passed: Boolean(resolvedImageUrl && imageCheck?.reachable),
      severity: !resolvedImageUrl ? "error" : imageCheck?.reachable ? "pass" : "warning",
      detail: !resolvedImageUrl
        ? "No og:image or twitter:image meta tag detected — cards will appear without rich preview media"
        : imageCheck?.reachable
          ? `Reachable (${imageCheck.contentType || "image"}${imageCheck.contentLength ? `, ${Math.round(imageCheck.contentLength / 1024)} KB` : ""})`
          : `Image check warning: ${imageCheck?.warning || "Unreachable"}`,
    },
    {
      id: "twitter_card",
      label: "twitter:card",
      passed: Boolean(parsed.twitter["twitter:card"]),
      severity: parsed.twitter["twitter:card"] ? "pass" : "warning",
      detail: parsed.twitter["twitter:card"]
        ? `Configured: ${parsed.twitter["twitter:card"]}`
        : "Missing explicit twitter:card (recommended: summary_large_image)",
    },
    {
      id: "og_url",
      label: "og:url / canonical",
      passed: Boolean(parsed.og["og:url"] || parsed.canonical),
      severity: parsed.og["og:url"] || parsed.canonical ? "pass" : "info",
      detail: parsed.og["og:url"] || parsed.canonical || "No canonical or og:url defined",
    },
  ];

  const passCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passCount / checks.length) * 100);

  const recommendedTitle = resolvedTitle || deployment.projectId?.repoName || finalObj.hostname;
  const recommendedDesc = resolvedDescription || "Production web deployment powered by Deployra.";
  const recommendedImg = resolvedImageUrl || `${baseObj.origin}/og-image.png`;

  const generatedSnippet = [
    `<title>${escapeHtmlAttr(recommendedTitle)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(recommendedDesc)}" />`,
    `<meta property="og:type" content="${escapeHtmlAttr(parsed.og["og:type"] || "website")}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(resolvedUrl)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(recommendedTitle)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(recommendedDesc)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(recommendedImg)}" />`,
    `<meta name="twitter:card" content="${escapeHtmlAttr(parsed.twitter["twitter:card"] || "summary_large_image")}" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(recommendedTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(recommendedDesc)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(recommendedImg)}" />`,
  ].join("\n");

  const result = {
    targetUrl,
    finalUrl: finalObj.toString(),
    statusCode: res.status,
    renderedMode,
    fetchDurationMs,
    score,
    preview: {
      title: resolvedTitle,
      description: resolvedDescription,
      image: resolvedImageUrl,
      imageAlt: parsed.og["og:image:alt"] || parsed.twitter["twitter:image:alt"] || resolvedTitle,
      url: resolvedUrl,
      domain: finalObj.hostname,
      siteName: resolvedSiteName,
      type: parsed.og["og:type"] || "website",
      favicon: parsed.favicon,
      canonical: parsed.canonical,
      twitterCard,
      themeColor: parsed.standard["theme-color"] || "#000000",
    },
    imageCheck,
    checks,
    tags: {
      og: parsed.og,
      twitter: parsed.twitter,
      standard: parsed.standard,
      all: parsed.metaTags,
      jsonLdCount: parsed.jsonLdCount,
    },
    generatedSnippet,
  };
  ogCache.set(cacheKey, result, 30_000);
  return result;
}
