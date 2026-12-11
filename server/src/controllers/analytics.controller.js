import crypto from "crypto";
import axios from "axios";
import { UAParser } from "ua-parser-js";
import Project from "../models/Project.js";
import AnalyticsEvent from "../models/AnalyticsEvent.js";
import Deployment from "../models/Deployment.js";
import User from "../models/User.js";
import { GitHubService } from "../services/providers/github.service.js";
import { decryptSecret } from "../utils/encryption.js";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { trackAiUsage } from "../utils/aiTracker.js";
import { generateProjectToken } from "./project.controller.js";
import { detectObservabilityTargets } from "../services/observability/repoDetector.service.js";
import { generateServiceInjection } from "../services/observability/injector.service.js";
import { verifyObservabilityDeep } from "../services/observability/verifier.service.js";
import { detectProfilingTarget, generateProfilingPr, verifyProfilingDeep } from "../services/observability/profiling.service.js";

// Helper: Resolve the public backend API base URL (must host /analytics.js and /api/analytics/track)
function resolvePublicApiUrl(req) {
  const configured =
    process.env.API_URL ||
    process.env.BACKEND_URL ||
    process.env.DEPLOYAI_API_URL ||
    process.env.RENDER_EXTERNAL_URL;
  if (configured && configured.trim() && !configured.includes("api.deployai.in")) {
    return configured.trim().replace(/\/+$/, "");
  }
  const forwardedProto = req?.headers?.["x-forwarded-proto"];
  const proto = forwardedProto
    ? String(forwardedProto).split(",")[0].trim()
    : (req?.protocol || "https");
  const host = req?.headers?.["x-forwarded-host"] || req?.get?.("host");
  if (host) {
    return `${proto}://${String(host).split(",")[0].trim()}`.replace(/\/+$/, "");
  }
  return "http://localhost:5000";
}

function resolvePublicIngestorUrl() {
  const candidates = [
    process.env.INGESTOR_PUBLIC_URL,
    process.env.INGESTOR_API_URL,
    process.env.INGESTOR_URL,
  ];
  for (const c of candidates) {
    if (!c || !c.trim()) continue;
    const clean = c.trim().replace(/\/+$/, "");
    if (
      clean.includes("ingestor.deployai.in") ||
      clean.includes("your-ingestor") ||
      clean.includes("localhost") ||
      clean.includes("127.0.0.1")
    ) {
      continue;
    }
    return clean;
  }
  return "https://deployraai-56i8.onrender.com";
}

function extractAnalyticsScriptInfo(htmlOrCode) {
  if (!htmlOrCode || typeof htmlOrCode !== "string") return null;
  const tagMatch = htmlOrCode.match(
    /<script\b([^>]*?\bsrc\s*=\s*["']([^"']*analytics\.js[^"']*)["'][^>]*)>/i
  );
  if (!tagMatch) return null;
  const attrs = tagMatch[1] || "";
  const src = tagMatch[2] || "";
  const tidMatch = attrs.match(/data-tracking-id\s*=\s*["']([^"']+)["']/i);
  return {
    fullTagStart: tagMatch[0],
    src,
    trackingId: tidMatch ? tidMatch[1] : null,
  };
}

function isWrongAnalyticsSrc(foundSrc, expectedApiUrl) {
  if (!foundSrc) return true;
  if (foundSrc.includes("api.deployai.in")) return true;
  try {
    const parsedFound = new URL(foundSrc, expectedApiUrl);
    const parsedExpected = new URL(expectedApiUrl);
    if (parsedFound.host !== parsedExpected.host) return true;
  } catch {
    if (!foundSrc.startsWith(`${expectedApiUrl}/`)) return true;
  }
  return false;
}

// Helper: Extract JSON block robustly
function extractJsonBlock(text) {
  const match = text.match(/\[\s*\{[\s\S]*\}\s*\]/);
  if (match) {
    return match[0];
  }
  // Try object match
  const objMatch = text.match(/\{\s*"[\s\S]*\}\s*/);
  if (objMatch) return objMatch[0];
  return text;
}

// Helper: Find Frontend Entry File robustly
async function findFrontendEntryFile(github, owner, repo, branch) {
  try {
    const tree = await github.getRepoTree(owner, repo, branch);
    if (!tree || tree.length === 0) return null;
    
    const matchingPaths = tree.filter(path => 
      path.endsWith('layout.tsx') || 
      path.endsWith('layout.jsx') || 
      path.endsWith('_document.tsx') || 
      path.endsWith('_document.jsx') || 
      path.endsWith('index.html')
    );

    // Filter out dist/build
    const cleanPaths = matchingPaths.filter(p => !p.includes('dist/') && !p.includes('build/') && !p.includes('.next/'));
    
    // Sort by depth so we prefer root files
    cleanPaths.sort((a, b) => a.split('/').length - b.split('/').length);

    if (cleanPaths.length > 0) {
      const bestMatch = cleanPaths[0];
      const file = await github.getFileContent(owner, repo, bestMatch, branch);
      let framework = bestMatch.includes('layout') ? 'next-app' : bestMatch.includes('_document') ? 'next-pages' : 'react/vite';
      if (file) return { path: bestMatch, content: file.content, sha: file.sha, framework };
    }
  } catch (err) {
    console.error("Tree search failed:", err.message);
  }
  return null;
}

export const analyzeProjectForAnalytics = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const user = await User.findById(req.user.userId);
    if (!user || !user.githubAccessTokenEncrypted) return res.status(400).json({ error: "GitHub not connected" });

    const githubToken = decryptSecret(user.githubAccessTokenEncrypted);
    const github = new GitHubService(githubToken);

    let { repoOwner, repoName, repoFullName } = project;
    if (!repoOwner) [repoOwner, repoName] = repoFullName.split('/');

    const defaultBranch = await github.getDefaultBranch(repoOwner, repoName);
    const entryFile = await findFrontendEntryFile(github, repoOwner, repoName, defaultBranch);

    if (!entryFile) {
      return res.status(200).json({
        type: 'analytics',
        message: 'Could not automatically detect a frontend layout file. You may need to install the script manually.',
        framework: 'unknown',
        action: 'Manual installation required',
        error: true
      });
    }

    return res.status(200).json({
      type: 'analytics',
      message: `Detected frontend entry point at ${entryFile.path}. We will inject a lightweight script tag into your layout file.`,
      framework: entryFile.framework,
      action: `Inject <script> into ${entryFile.path}`,
      error: false
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to analyze project' });
  }
};

export const analyzeProjectForObservability = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const user = await User.findById(req.user.userId);
    if (!user || !user.githubAccessTokenEncrypted) return res.status(400).json({ error: "GitHub not connected" });

    const githubToken = decryptSecret(user.githubAccessTokenEncrypted);
    const github = new GitHubService(githubToken);

    let { repoOwner, repoName, repoFullName } = project;
    if (!repoOwner) [repoOwner, repoName] = repoFullName.split('/');

    const isFast = req.query?.fast === '1' || req.body?.fast === true;
    const defaultBranch = await github.getDefaultBranch(repoOwner, repoName);
    const detected = await detectObservabilityTargets(github, project, repoOwner, repoName, defaultBranch, {
      useAiRefinement: isFast ? false : "always",
      userId: req.user.userId,
    });

    if (detected.language === 'unknown') {
      return res.status(200).json({
        type: 'observability',
        message: detected.reason || 'Could not find supported project manifests. Manual installation may be required.',
        framework: 'unknown',
        frameworkLabel: 'Unknown',
        action: 'Manual installation required',
        services: [],
        error: true,
      });
    }

    const publicServices = detected.services.map((s) => ({
      role: s.role,
      runtime: s.runtime,
      framework: s.framework,
      frameworkLabel: s.frameworkLabel,
      targetRoot: s.targetRoot,
      entryFile: s.entryFile,
      action: s.action,
      evidence: s.evidence,
    }));

    return res.status(200).json({
      type: 'observability',
      message: detected.reason,
      framework: detected.framework,
      frameworkLabel: detected.frameworkLabel,
      runtime: detected.runtime,
      role: detected.role,
      entryFile: detected.entryFile,
      action: detected.action,
      confidence: detected.confidence,
      detectionSource: detected.detectionSource,
      isFrontendOnly: detected.isFrontendOnly,
      isFullstackMonorepo: detected.isFullstackMonorepo,
      services: publicServices,
      error: false,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to analyze project' });
  }
};

export const autoInjectAnalytics = async (req, res) => {
  try {
    const { projectId } = req.params;
    const userId = req.user.userId;

    const project = await Project.findOne({ _id: projectId, userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    // Ensure project exists in Postgres (used by Ingestor token/project verification)
    if (!project.analytics) project.analytics = {};
    if (!project.analytics.trackingId) {
      project.analytics.trackingId = generateProjectToken(project._id.toString());
    }
    if (!project.analytics.rumWriteKey) {
      project.analytics.rumWriteKey = crypto.randomBytes(16).toString("hex");
    }
    await project.save();
    try {
      const { syncProjectToPostgres } = await import("../utils/postgresSync.js");
      await syncProjectToPostgres(project);
    } catch {}

    const ingestorBase = resolvePublicIngestorUrl();
    
    if (!project.analytics?.enabled || !project.analytics?.trackingId) {
      if (!project.analytics) project.analytics = {};
      project.analytics.enabled = true;
      if (!project.analytics.trackingId) {
        project.analytics.trackingId = generateProjectToken(project._id.toString());
      }
      project.analytics.enabledAt = new Date();
      await project.save();
    }

    const user = await User.findById(userId);
    if (!user || !user.githubAccessTokenEncrypted) return res.status(400).json({ error: "GitHub not connected" });

    const githubToken = decryptSecret(user.githubAccessTokenEncrypted);
    const github = new GitHubService(githubToken);

    let { repoOwner, repoName, repoFullName } = project;
    if (!repoOwner) [repoOwner, repoName] = repoFullName.split('/');

    const defaultBranch = await github.getDefaultBranch(repoOwner, repoName);
    const defaultSha = await github.getBranchSha(repoOwner, repoName, defaultBranch);

    const entryFileCheck = await findFrontendEntryFile(github, repoOwner, repoName, defaultBranch);
    if (!entryFileCheck) return res.status(400).json({ error: "Could not find frontend entry file to inject." });

    const apiUrl = resolvePublicApiUrl(req);
    const scriptTag = `<script defer src="${apiUrl}/analytics.js" data-tracking-id="${project.analytics.trackingId}"></script>`;

    let newContent = null;
    const existingScriptRegex = /<script\b[^>]*\bsrc\s*=\s*["'][^"']*\/analytics\.js[^"']*["'][^>]*>\s*<\/script>/i;
    if (existingScriptRegex.test(entryFileCheck.content)) {
      const replaced = entryFileCheck.content.replace(existingScriptRegex, scriptTag);
      if (replaced === entryFileCheck.content) {
        return res.status(400).json({
          error: `Web Analytics script in ${entryFileCheck.path} is already up to date (${apiUrl}/analytics.js). Redeploy your site and visit it to send events.`
        });
      }
      newContent = replaced;
    }

    const timestamp = Date.now();
    const newBranchName = `deployai/analytics-inject-${timestamp}`;
    await github.createBranch(repoOwner, repoName, newBranchName, defaultSha);

    const entryFile = await findFrontendEntryFile(github, repoOwner, repoName, newBranchName);
    if (!entryFile) return res.status(400).json({ error: "Could not find frontend entry file to inject." });

    if (!newContent) {
      if (!process.env.GEMINI_API_KEY) return res.status(400).json({ error: "AI Provider not configured. Please add GEMINI_API_KEY." });
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

      const frontendPrompt = `You are an expert web developer AI.
We need to inject a web analytics tracking script into the <head> of this frontend layout file.

File Path: ${entryFile.path}

--- START UNTRUSTED CODE ---
Original File Content:
\`\`\`
${entryFile.content}
\`\`\`
--- END UNTRUSTED CODE ---

Script to inject:
\`\`\`html
${scriptTag}
\`\`\`

Task:
- If an existing <script> referencing "analytics.js" is already present, replace it with the exact script tag above so there are no duplicate or stale analytics.js scripts.
- Otherwise inject the script tag into the <head> section of the document (preserving valid HTML or JSX syntax).
CRITICAL: Return ONLY the raw new file content. Do NOT wrap it in markdown formatting blocks like \`\`\`javascript.`;

      const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
      const result = await model.generateContent(frontendPrompt);
      await trackAiUsage(userId, projectId, 'analytics_insight');

      newContent = result.response.text().trim();
      const blockMatch = newContent.match(/```[a-z]*\n([\s\S]*?)```/);
      if (blockMatch) {
         newContent = blockMatch[1].trim();
      } else {
         newContent = newContent.replace(/^```[a-z]*\n/, "").replace(/```$/, "").trim();
      }
    }

    if (!newContent || newContent === entryFile.content) return res.status(400).json({ error: "AI failed to modify the file." });

    const blobRes = await github.api.post(`/repos/${repoOwner}/${repoName}/git/blobs`, { content: newContent, encoding: "utf-8" });
    
    const treeRes = await github.api.post(`/repos/${repoOwner}/${repoName}/git/trees`, {
       base_tree: defaultSha,
       tree: [{ path: entryFile.path, mode: "100644", type: "blob", sha: blobRes.data.sha }]
    });

    const commitRes = await github.api.post(`/repos/${repoOwner}/${repoName}/git/commits`, {
       message: "feat: inject DeployAI Analytics Script",
       tree: treeRes.data.sha,
       parents: [defaultSha]
    });

    await github.api.patch(`/repos/${repoOwner}/${repoName}/git/refs/heads/${newBranchName}`, { sha: commitRes.data.sha });

    const prBody = `DeployAI automatically injected Web Analytics into your project.\n\nScript URL: \`${apiUrl}/analytics.js\`\n\nFiles modified:\n- \`${entryFile.path}\`\n\n*Safety note: Please review the AI generated code carefully before merging.*`;
    const pr = await github.createPullRequest(repoOwner, repoName, "feat: inject DeployAI Analytics Script", prBody, newBranchName, defaultBranch);

    return res.json({ prUrl: pr.html_url, prNumber: pr.number, branch: newBranchName, file: entryFile.path, apiUrl, scriptTag });
  } catch (error) {
    if (error.response?.status === 401) return res.status(401).json({ error: "GitHub integration expired." });
    if (error.response?.status === 404) return res.status(404).json({ error: "Repository not found." });
    if (error.message?.includes("503") || error.message?.includes("Service Unavailable")) {
       return res.status(503).json({ error: "Google AI Service is currently experiencing high demand. Please try again in a few moments." });
    }
    return res.status(500).json({ error: error.message || "Failed to auto-inject analytics" });
  }
};

export const autoInjectObservability = async (req, res) => {
  try {
    const { projectId } = req.params;
    const userId = req.user.userId;

    const project = await Project.findOne({ _id: projectId, userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    // Ensure project exists in Postgres (used by Ingestor token/project verification)
    if (!project.analytics) project.analytics = {};
    if (!project.analytics.trackingId) {
      project.analytics.trackingId = generateProjectToken(project._id.toString());
    }
    if (!project.analytics.rumWriteKey) {
      project.analytics.rumWriteKey = crypto.randomBytes(16).toString("hex");
    }
    await project.save();
    try {
      const { syncProjectToPostgres } = await import("../utils/postgresSync.js");
      await syncProjectToPostgres(project);
    } catch {}

    const ingestorBase = resolvePublicIngestorUrl();

    const user = await User.findById(userId);
    if (!user || !user.githubAccessTokenEncrypted) return res.status(400).json({ error: "GitHub not connected" });

    const githubToken = decryptSecret(user.githubAccessTokenEncrypted);
    const github = new GitHubService(githubToken);

    let { repoOwner, repoName, repoFullName } = project;
    if (!repoOwner) [repoOwner, repoName] = repoFullName.split('/');

    const defaultBranch = await github.getDefaultBranch(repoOwner, repoName);
    const defaultSha = await github.getBranchSha(repoOwner, repoName, defaultBranch);

    const detected = await detectObservabilityTargets(github, project, repoOwner, repoName, defaultBranch, {
      useAiRefinement: true,
      userId,
    });

    if (detected.language === "unknown") {
      return res.status(400).json({ error: "Could not detect language or framework. Supported manifests not found." });
    }

    const timestamp = Date.now();
    const newBranchName = `deployai/observability-inject-${timestamp}`;
    await github.createBranch(repoOwner, repoName, newBranchName, defaultSha);

    if (!process.env.GEMINI_API_KEY) return res.status(400).json({ error: "AI Provider not configured. Please add GEMINI_API_KEY." });
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    // For fullstack monorepos, instrument both primary backend and primary frontend targets; otherwise instrument primary target
    const targetsToInject = [];
    if (detected.isFullstackMonorepo) {
      const backendSvc = detected.services.find((s) => s.role === "backend");
      const frontendSvc = detected.services.find((s) => s.role === "frontend");
      if (backendSvc) targetsToInject.push(backendSvc);
      if (frontendSvc) targetsToInject.push(frontendSvc);
    }
    if (targetsToInject.length === 0) {
      const primarySvc =
        detected.services.find((s) => s.targetRoot === detected.targetRoot && s.framework === detected.framework) ||
        detected.services[0];
      if (primarySvc) targetsToInject.push(primarySvc);
    }

    const entryByPath = new Map();
    const modifiedFiles = [];

    for (const svc of targetsToInject) {
      const injected = await generateServiceInjection({
        svc,
        project,
        userId,
        github,
        repoOwner,
        repoName,
        branch: newBranchName,
        ingestorBase,
        model,
      });
      for (const entry of injected.treeEntries) {
        entryByPath.set(entry.path, entry);
      }
      for (const f of injected.modifiedFiles) {
        if (!modifiedFiles.includes(f)) modifiedFiles.push(f);
      }
    }

    const treeEntries = [...entryByPath.values()];

    if (modifiedFiles.length === 0) {
      return res.status(400).json({ error: "AI could not safely modify any files. Please use manual setup." });
    }

    // Track AI Usage for Observability Auto-Inject
    await trackAiUsage(userId, projectId, 'auto_pr_fix');

    const treeRes = await github.api.post(`/repos/${repoOwner}/${repoName}/git/trees`, {
       base_tree: defaultSha,
       tree: treeEntries
    });

    const commitRes = await github.api.post(`/repos/${repoOwner}/${repoName}/git/commits`, {
       message: "feat: inject DeployAI Observability SDK",
       tree: treeRes.data.sha,
       parents: [defaultSha]
    });

    await github.api.patch(`/repos/${repoOwner}/${repoName}/git/refs/heads/${newBranchName}`, { sha: commitRes.data.sha });

    const prBody = `DeployAI automatically injected Observability (${detected.frameworkLabel}) into your project.\n\nDetected Stack: \`${detected.frameworkLabel}\` (${detected.detectionSource})\n\nFiles modified:\n${modifiedFiles.map(f => `- \`${f}\``).join('\n')}\n\n*Safety note: Please review the AI generated code carefully before merging.*`;
    const pr = await github.createPullRequest(repoOwner, repoName, "feat: inject DeployAI Observability SDK", prBody, newBranchName, defaultBranch);

    return res.json({
      prUrl: pr.html_url,
      prNumber: pr.number,
      branch: newBranchName,
      file: modifiedFiles.join(", "),
      files: modifiedFiles,
      framework: detected.framework,
      frameworkLabel: detected.frameworkLabel,
      ingestorBase,
      services: targetsToInject.map((s) => ({
        role: s.role,
        framework: s.framework,
        frameworkLabel: s.frameworkLabel,
        entryFile: s.entryFile,
        targetRoot: s.targetRoot,
      })),
    });
  } catch (error) {
    if (error.response?.status === 401) return res.status(401).json({ error: "GitHub integration expired." });
    if (error.response?.status === 404) return res.status(404).json({ error: "Repository not found." });
    if (error.message?.includes("503") || error.message?.includes("Service Unavailable")) {
       return res.status(503).json({ error: "Google AI Service is currently experiencing high demand. Please try again in a few moments." });
    }
    return res.status(500).json({ error: error.message || "Failed to auto-inject observability" });
  }
};


export const verifyAnalytics = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    if (!project.analytics) project.analytics = {};
    if (!project.analytics.trackingId) {
      project.analytics.trackingId = generateProjectToken(project._id.toString());
      await project.save();
    }

    const trackingId = project.analytics.trackingId;
    const eventCount = await AnalyticsEvent.countDocuments({
      $or: [{ projectId: project._id }, { trackingId }]
    });

    if (eventCount > 0) {
      project.analytics.enabled = true;
      project.analytics.verified = true;
      if (!project.analytics.enabledAt) project.analytics.enabledAt = new Date();
      await project.save();
      return res.json({ verified: true, success: true, eventCount });
    }

    // Run deep diagnostics to explain WHY no events have arrived yet
    const expectedApiUrl = resolvePublicApiUrl(req);
    const expectedScriptSrc = `${expectedApiUrl}/analytics.js`;

    let repoEntryPath = null;
    let defaultBranch = null;
    let repoScriptInfo = null;
    let openPrUrl = null;
    let openPrNumber = null;

    try {
      const user = await User.findById(req.user.userId).lean();
      if (user?.githubAccessTokenEncrypted && (project.repoFullName || (project.repoOwner && project.repoName))) {
        const githubToken = decryptSecret(user.githubAccessTokenEncrypted);
        const github = new GitHubService(githubToken);
        let { repoOwner, repoName, repoFullName } = project;
        if (!repoOwner && repoFullName) [repoOwner, repoName] = repoFullName.split("/");

        if (repoOwner && repoName) {
          defaultBranch = await github.getDefaultBranch(repoOwner, repoName);
          const prsRes = await github.api.get(`/repos/${repoOwner}/${repoName}/pulls?state=open&per_page=15`);
          const openAnalyticsPr = (prsRes.data || []).find((pr) =>
            pr?.head?.ref?.startsWith("deployai/analytics-inject-")
          );
          if (openAnalyticsPr) {
            openPrUrl = openAnalyticsPr.html_url;
            openPrNumber = openAnalyticsPr.number;
          }

          const entryFile = await findFrontendEntryFile(github, repoOwner, repoName, defaultBranch);
          if (entryFile) {
            repoEntryPath = entryFile.path;
            repoScriptInfo = extractAnalyticsScriptInfo(entryFile.content);
          }
        }
      }
    } catch (ghErr) {
      console.warn("[VerifyAnalytics] GitHub audit skipped:", ghErr.message);
    }

    // Probe live deployed URL
    let liveUrl = null;
    let liveScriptInfo = null;
    let liveReachable = false;
    try {
      const latestDep = await Deployment.findOne({ projectId: project._id }).sort({ createdAt: -1 }).lean();
      const rawDomain =
        project.domains?.[0]?.domain ||
        (typeof project.domains?.[0] === "string" ? project.domains[0] : null) ||
        latestDep?.finalSummary?.frontendUrl ||
        latestDep?.deploymentUrl ||
        latestDep?.providerUrl ||
        (project.subdomain ? `${project.subdomain}.deployai.app` : null);
      if (rawDomain) {
        liveUrl = rawDomain.startsWith("http") ? rawDomain : `https://${rawDomain}`;
        const liveRes = await axios.get(liveUrl, {
          timeout: 5000,
          validateStatus: () => true,
          headers: { "User-Agent": "DeployAI-Analytics-Verifier/1.0" },
        });
        if (liveRes.status >= 200 && liveRes.status < 400 && typeof liveRes.data === "string") {
          liveReachable = true;
          liveScriptInfo = extractAnalyticsScriptInfo(liveRes.data);
        }
      }
    } catch (liveErr) {
      console.warn("[VerifyAnalytics] Live probe skipped:", liveErr.message);
    }

    const foundScript = liveScriptInfo || repoScriptInfo;
    const wrongScriptUrl =
      foundScript && isWrongAnalyticsSrc(foundScript.src, expectedApiUrl) ? foundScript.src : null;
    const trackingIdMismatch =
      foundScript && foundScript.trackingId && foundScript.trackingId !== trackingId;

    let message = "No analytics events received yet. Please ensure you have deployed the changes and visited the site.";
    if (wrongScriptUrl) {
      const where = liveScriptInfo && isWrongAnalyticsSrc(liveScriptInfo.src, expectedApiUrl)
        ? `live site (${liveUrl})`
        : `${repoEntryPath || "your repository"}`;
      message = `Outdated or unreachable script URL detected in ${where}: "${wrongScriptUrl}". It must be "${expectedScriptSrc}" so tracking beacons reach /api/analytics/track. Re-run AI Setup to open a fix PR (or update the <script> src manually), merge/redeploy, then visit the site.`;
    } else if (trackingIdMismatch) {
      message = `Script found in ${liveScriptInfo ? "live site" : repoEntryPath}, but data-tracking-id does not match this project's tracking ID. Replace the <script> tag from Step 1 and redeploy.`;
    } else if (openPrUrl) {
      message = `Analytics PR #${openPrNumber} is still open on GitHub. Merge it, wait for your deployment to finish rebuilding, open ${liveUrl || "your site"} in a browser, then click Verify again.`;
    } else if (repoScriptInfo && !liveScriptInfo && liveUrl) {
      message = `Analytics script is present in ${repoEntryPath} (${defaultBranch}), but not yet detected on ${liveUrl}. Trigger a redeploy so the new build goes live, visit the site once, and verify again.`;
    } else if (!foundScript) {
      message = `No analytics.js script tag was found in ${repoEntryPath || "your repository"}${liveUrl ? ` or on ${liveUrl}` : ""}. Use Manual Setup or AI Agent Setup, merge/deploy the change, and visit your site once.`;
    } else if (liveScriptInfo && !wrongScriptUrl && !trackingIdMismatch) {
      message = `Valid analytics script (${expectedScriptSrc}) is live on ${liveUrl}, but 0 events have arrived yet. Open ${liveUrl} in a browser tab (disable any ad-blocker) to fire a pageview, then click Verify Installation again.`;
    }

    return res.json({
      verified: false,
      success: true,
      eventCount: 0,
      message,
      diagnostics: {
        expectedScriptSrc,
        trackingId,
        repoEntryPath,
        defaultBranch,
        openPrUrl,
        openPrNumber,
        repoHasScript: Boolean(repoScriptInfo),
        repoScriptSrc: repoScriptInfo?.src || null,
        liveUrl,
        liveReachable,
        liveHasScript: Boolean(liveScriptInfo),
        liveScriptSrc: liveScriptInfo?.src || null,
        wrongScriptUrl,
        trackingIdMismatch: Boolean(trackingIdMismatch),
      },
    });
  } catch (error) {
    console.error("[VerifyAnalytics] Error:", error?.message || error);
    return res.status(500).json({ error: "Failed to verify analytics" });
  }
};

export const trackAnalytics = async (req, res) => {
  try {
    const { trackingId, eventType, eventName, path, fullUrl, hostname, referrer, environment, metadata } = req.body;
    if (!trackingId || !eventType) return res.status(400).json({ error: "Missing required tracking fields" });
    
    const project = await Project.findOne({ "analytics.trackingId": trackingId });
    if (!project) return res.status(404).json({ error: "Project not found" });
    
    const userAgentStr = req.headers["user-agent"] || "";
    const rawForwarded = req.headers["x-forwarded-for"];
    const ipAddress = (Array.isArray(rawForwarded) ? rawForwarded[0] : String(rawForwarded || req.socket?.remoteAddress || ""))
      .split(",")[0]
      .trim();
    
    const parser = new UAParser(userAgentStr);
    const browser = parser.getBrowser().name || "unknown";
    const os = parser.getOS().name || "unknown";
    const device = parser.getDevice().type || "desktop";
    
    const visitorHash = crypto.createHash("sha256").update(ipAddress + userAgentStr).digest("hex");
    
    const event = new AnalyticsEvent({
      projectId: project._id,
      trackingId,
      eventType,
      eventName,
      visitorHash,
      path: path || "/",
      fullUrl,
      hostname,
      referrer,
      environment: environment || "production",
      browser,
      os,
      device,
      metadata: metadata || {}
    });
    
    await event.save();

    if (!project.analytics?.verified || !project.analytics?.enabled) {
      await Project.updateOne(
        { _id: project._id },
        {
          $set: {
            "analytics.verified": true,
            "analytics.enabled": true,
            ...(!project.analytics?.enabledAt ? { "analytics.enabledAt": new Date() } : {}),
          },
        }
      ).catch(() => {});
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(500).json({ error: "Internal server error" });
  }
};


export const verifyObservability = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const user = await User.findById(req.user.userId).lean();
    const report = await verifyObservabilityDeep({ project, user, req });
    return res.json(report);
  } catch (err) {
    console.error("[VerifyObservability] Unexpected error:", err?.message || err);
    return res.status(500).json({ error: "Failed to verify observability" });
  }
};

export const analyzeProjectForProfiling = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const user = await User.findById(req.user.userId);
    if (!user || !user.githubAccessTokenEncrypted) return res.status(400).json({ error: "GitHub not connected" });

    const github = new GitHubService(decryptSecret(user.githubAccessTokenEncrypted));
    let { repoOwner, repoName, repoFullName } = project;
    if (!repoOwner) [repoOwner, repoName] = repoFullName.split("/");

    const isFast = req.query?.fast === "1" || req.body?.fast === true;
    const defaultBranch = await github.getDefaultBranch(repoOwner, repoName);
    const detected = await detectProfilingTarget({
      github,
      project,
      repoOwner,
      repoName,
      branch: defaultBranch,
      userId: req.user.userId,
      useAiRefinement: isFast ? false : "always",
    });

    if (detected.language === "unknown") {
      return res.status(200).json({
        type: "profiling",
        framework: "unknown",
        frameworkLabel: "Unknown",
        profilingMode: "unknown",
        action: "Manual setup required",
        message: detected.reason || "Could not detect repository runtime or framework.",
        services: [],
        error: true,
      });
    }

    return res.status(200).json({
      type: "profiling",
      framework: detected.framework,
      frameworkLabel: detected.frameworkLabel,
      runtime: detected.runtime,
      role: detected.role,
      profilingMode: detected.profilingMode,
      isFrontendOnly: detected.isFrontendOnly,
      isFullstackMonorepo: detected.isFullstackMonorepo,
      entryFile: detected.entryFile,
      action: detected.action,
      confidence: detected.confidence,
      detectionSource: detected.detectionSource,
      services: (detected.services || []).map((s) => ({
        role: s.role,
        framework: s.framework,
        frameworkLabel: s.frameworkLabel,
        targetRoot: s.targetRoot,
        entryFile: s.entryFile,
      })),
      message: detected.reason,
      error: false,
    });
  } catch (error) {
    console.error("[AnalyzeProfiling] Error:", error);
    return res.status(500).json({ error: "Failed to analyze project for profiling" });
  }
};

export const verifyProfiling = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const user = await User.findById(req.user.userId).lean();
    const report = await verifyProfilingDeep({ project, user, req });
    return res.json(report);
  } catch (error) {
    console.error("[VerifyProfiling] Error:", error);
    return res.status(500).json({ error: "Failed to verify profiling telemetry" });
  }
};

export const autoInjectProfiling = async (req, res) => {
  try {
    const { projectId } = req.params;
    const userId = req.user.userId;

    const project = await Project.findOne({ _id: projectId, userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    if (!project.analytics) project.analytics = {};
    if (!project.analytics.trackingId) {
      project.analytics.trackingId = generateProjectToken(project._id.toString());
    }
    if (!project.analytics.rumWriteKey) {
      project.analytics.rumWriteKey = crypto.randomBytes(16).toString("hex");
    }
    await project.save();
    try {
      const { syncProjectToPostgres } = await import("../utils/postgresSync.js");
      await syncProjectToPostgres(project);
    } catch {}

    const user = await User.findById(userId);
    if (!user || !user.githubAccessTokenEncrypted) return res.status(400).json({ error: "GitHub not connected" });

    const github = new GitHubService(decryptSecret(user.githubAccessTokenEncrypted));
    let { repoOwner, repoName, repoFullName } = project;
    if (!repoOwner) [repoOwner, repoName] = repoFullName.split("/");

    const result = await generateProfilingPr({
      project,
      user,
      github,
      repoOwner,
      repoName,
    });

    return res.json(result);
  } catch (error) {
    if (error.response?.status === 401) return res.status(401).json({ error: "GitHub integration expired." });
    if (error.response?.status === 404) return res.status(404).json({ error: "Repository not found." });
    if (error.message?.includes("503") || error.message?.includes("Service Unavailable")) {
      return res.status(503).json({ error: "Google AI Service is currently experiencing high demand. Please try again in a few moments." });
    }
    return res.status(error.message?.includes("not configured") || error.message?.includes("Could not detect") ? 400 : 500).json({
      error: error.message || "Failed to auto-inject profiling",
    });
  }
};
