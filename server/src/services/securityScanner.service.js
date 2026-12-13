import pLimit from "p-limit";
import { GoogleGenerativeAI } from "@google/generative-ai";
import Project from "../models/Project.js";
import SecurityScan from "../models/SecurityScan.js";
import SecurityVulnerability from "../models/SecurityVulnerability.js";
import FixPullRequest from "../models/FixPullRequest.js";
import AiUsage from "../models/AiUsage.js";
import { GitHubService } from "./providers/github.service.js";
import { resolveGithubTokenForUser, extractOwnerAndRepo } from "./agentReviewEngine.service.js";
import { validateFindingCandidate } from "./agentPatchValidator.service.js";
import { unpackGithubTarball } from "./securityTarball.service.js";
import {
  buildFingerprint,
  buildMultiFileSecurityBundles,
  scanDependenciesWithOsv,
  scanForHardcodedSecrets,
} from "./securityStaticAnalyzer.service.js";

const scanJobQueue = pLimit(1);
const bundleAuditLimit = pLimit(2);

const ALLOWED_CATEGORIES = new Set([
  "injection",
  "auth_bypass",
  "credential_exposure",
  "ssrf",
  "race_condition",
  "cve_dependency",
  "mass_assignment",
  "xss",
  "crypto",
  "misconfiguration",
]);

function extractDeclaredDepsFromFiles(filesMap) {
  const deps = new Set();
  for (const [p, content] of filesMap.entries()) {
    if (p === "package.json" || p.endsWith("/package.json")) {
      try {
        const parsed = JSON.parse(content);
        for (const map of [parsed.dependencies, parsed.devDependencies, parsed.peerDependencies]) {
          if (map && typeof map === "object") {
            Object.keys(map).forEach((k) => deps.add(k));
          }
        }
      } catch {}
    }
  }
  return deps;
}

function parseJsonSafe(rawText) {
  let cleaned = String(rawText || "").trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  }
  return JSON.parse(cleaned);
}

async function auditMultiFileBundleWithAi({ bundle, envKeysSummary, projectName }) {
  if (!process.env.GEMINI_API_KEY) {
    return { findings: [], tokensUsed: 0, modelUsed: null };
  }

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const models = ["gemini-2.5-flash", "gemini-2.0-flash"];

  const filesText = bundle.files
    .map(
      (f) =>
        `=== FILE: ${f.filePath} (sinks: ${f.sinks.join(", ") || "none"}) ===\n${f.numberedContent}`
    )
    .join("\n\n");

  const prompt = `You are a Principal Application Security Engineer performing a DEEP MULTI-FILE vulnerability audit on "${projectName}".
You are given a cross-file execution trace bundle starting at "${bundle.entryPath}" together with its imported middleware, helpers, and schemas.
Detected dangerous sink classes in this bundle: ${bundle.sinksDetected.join(", ") || "general"}
Configured DeployAI Env Keys (values omitted): ${JSON.stringify(envKeysSummary)}

HUNT SPECIFICALLY FOR COMPLEX, HIDDEN, MULTI-LINE & CROSS-FILE VULNERABILITIES (DO NOT report trivial formatting/style issues):
1. Cross-file IDOR / Broken Access Control (route checks auth or passes ID to controller/service which queries/updates by ID without enforcing ownership).
2. Auth Middleware Bypass & SSR/RSC Prop Leaks (middleware matcher gaps, unauthenticated routes, passing passwordHash/encrypted tokens into client components).
3. Race Conditions & TOCTOU (check-then-mutate across multiple lines without atomic DB operators or transactions).
4. Injection, SSRF & Prototype Pollution across module boundaries (tainted req input flowing into SQL/Mongo $where/$regex ReDoS, eval/exec, fetch(userUrl), path traversal, deepMerge __proto__, XSS).
5. Mass Assignment (req.body spread directly into DB create/update overwriting role/plan/system IDs).
6. Cryptographic & Timing Flaws (=== instead of timingSafeEqual on HMAC/secrets, jwt.decode without signature verification, hardcoded fallback secrets, NEXT_PUBLIC_/VITE_ secret exposure).

STRICT PRECISION RULES:
- Only report genuine vulnerabilities with clear exploit mechanics backed by exact lines in the provided files.
- "filePath" MUST be one of the exact file paths above.
- "startLine" & "endLine" MUST match the exact LINE-NUMBERED lines in that file (multi-line range allowed, e.g. 24 to 38).
- "callChain" should list each cross-file or multi-step hop, e.g. ["middleware.ts:12 (skips check)", "routes/chat.ts:27 (no userId check)", "models/User.ts:44"].
- "suggestedCode" MUST ONLY contain the replacement for lines startLine..endLine itself — NEVER duplicate/include line endLine+1 or surrounding context lines, and preserve exact leading indentation on every line. Leave "" if cross-file architectural guidance only.

EXECUTION BUNDLE:
${filesText}

Respond ONLY with valid JSON:
{
  "findings": [
    {
      "severity": "critical|high|medium|low",
      "category": "injection|auth_bypass|credential_exposure|ssrf|race_condition|mass_assignment|xss|crypto|misconfiguration",
      "title": "Concise vulnerability title",
      "filePath": "exact/path/to/file.ts",
      "startLine": 27,
      "endLine": 31,
      "relatedFiles": ["file1.ts", "file2.ts"],
      "callChain": ["file1.ts:14 -> ...", "file2.ts:27 -> ..."],
      "description": "Deep technical explanation of the multi-line / cross-file vulnerability",
      "attackVector": "Concrete step-by-step exploit scenario",
      "remediation": "How to fix safely",
      "suggestedCode": "exact replacement code for startLine..endLine or empty string"
    }
  ]
}`;

  for (const modelName of models) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
      });
      const result = await model.generateContent(prompt, {
        signal: AbortSignal.timeout(45000),
      });
      const parsed = parseJsonSafe(result.response.text());
      const usage = result.response.usageMetadata || {};
      return {
        findings: Array.isArray(parsed?.findings) ? parsed.findings : [],
        tokensUsed: Number(usage.totalTokenCount || 0),
        modelUsed: modelName,
      };
    } catch (err) {
      if (err?.name === "AbortError" || err?.name === "TimeoutError") {
        console.warn(`[SecurityScan] Bundle audit timeout on ${modelName} for ${bundle.entryPath}`);
        break;
      }
    }
  }
  return { findings: [], tokensUsed: 0, modelUsed: null };
}

/**
 * Starts a manual-only Deep Security Scan record and executes it in the bounded background queue.
 */
export async function startManualSecurityScan({
  userId,
  projectId,
  environment = "production",
  branchOverride = null,
  publishGithubStatus = false,
}) {
  const project = await Project.findOne({ _id: projectId, userId });
  if (!project) throw new Error("Project not found or access denied.");

  const { owner, repo } = extractOwnerAndRepo(project);
  const token = await resolveGithubTokenForUser(userId);
  const github = new GitHubService(token);

  const branch = branchOverride || project.selectedBranch || (await github.getDefaultBranch(owner, repo));
  const commit = await github.getCommit(owner, repo, branch);
  const commitSha = commit?.sha || branch;

  const scan = await SecurityScan.create({
    userId,
    projectId,
    repoFullName: `${owner}/${repo}`,
    branch,
    commitSha,
    environment: environment === "preview" ? "preview" : "production",
    triggerType: "manual",
    status: "queued",
    currentPhase: "Queued for deep cross-file scan...",
    githubCommitUrl: commit?.html_url || null,
  });

  // Run cleanly in single-concurrency queue without blocking HTTP request
  scanJobQueue(() =>
    executeDeepSecurityScan({ scanId: scan._id, userId, projectId, publishGithubStatus })
  ).catch((err) => {
    console.error(`[SecurityScan] Background scan ${scan._id} error:`, err.message);
  });

  return scan;
}

async function executeDeepSecurityScan({ scanId, userId, projectId, publishGithubStatus }) {
  const startedAt = Date.now();
  const scan = await SecurityScan.findById(scanId);
  if (!scan) return null;

  try {
    scan.status = "running";
    scan.currentPhase = "Downloading repository archive...";
    await scan.save();

    const project = await Project.findOne({ _id: projectId, userId });
    if (!project) throw new Error("Project no longer exists.");
    const { owner, repo } = extractOwnerAndRepo(project);
    const token = await resolveGithubTokenForUser(userId);
    const github = new GitHubService(token);

    // Stage 1: Single-request tarball download & bounded unpack
    const tarGzBuf = await github.getRepoTarball(owner, repo, scan.commitSha);
    const filesMap = unpackGithubTarball(tarGzBuf);
    const declaredDeps = extractDeclaredDepsFromFiles(filesMap);

    scan.filesScannedCount = filesMap.size;
    scan.currentPhase = `Running secret & OSV CVE audit across ${filesMap.size} files...`;
    await scan.save();

    const secretFindings = scanForHardcodedSecrets(filesMap, projectId);
    const osvResult = await scanDependenciesWithOsv(filesMap, projectId);

    scan.dependenciesCheckedCount = osvResult.dependenciesCheckedCount;
    scan.currentPhase = "Building cross-file execution graph...";
    await scan.save();

    // Stage 2: Cross-file bundle construction & multi-file deep AI analysis
    const bundles = buildMultiFileSecurityBundles(filesMap);
    scan.bundlesAnalyzedCount = bundles.length;
    scan.currentPhase = `Auditing ${bundles.length} cross-file execution bundles...`;
    await scan.save();

    const envKeysSummary = {
      frontend: (project.configuration?.envVariables?.frontend || []).map((e) => e.key),
      backend: (project.configuration?.envVariables?.backend || []).map((e) => e.key),
      shared: (project.configuration?.envVariables?.shared || []).map((e) => e.key),
    };

    const bundleResults = await Promise.all(
      bundles.map((bundle) =>
        bundleAuditLimit(() =>
          auditMultiFileBundleWithAi({
            bundle,
            envKeysSummary,
            projectName: project.repoName || scan.repoFullName,
          })
        )
      )
    );

    let totalTokens = 0;
    let modelUsed = null;
    const rawAiFindings = [];
    for (const r of bundleResults) {
      totalTokens += r.tokensUsed || 0;
      if (r.modelUsed) modelUsed = r.modelUsed;
      for (const f of r.findings || []) {
        rawAiFindings.push(f);
      }
    }

    // Stage 3: Patch validation & structural normalization
    scan.currentPhase = "Validating findings & reconciling vulnerability history...";
    await scan.save();

    const validatedFindingsMap = new Map();
    const addCandidate = (candidate) => {
      if (!candidate?.fingerprint) return;
      if (!validatedFindingsMap.has(candidate.fingerprint)) {
        validatedFindingsMap.set(candidate.fingerprint, candidate);
      }
    };

    for (const sf of secretFindings) addCandidate(sf);
    for (const cf of osvResult.findings) addCandidate(cf);

    for (const af of rawAiFindings) {
      const filePath = String(af?.filePath || "").trim();
      const fileContent = filesMap.get(filePath);
      if (!fileContent) continue;

      const startLine = Number.parseInt(af?.startLine, 10) || 1;
      const endLine = Math.max(startLine, Number.parseInt(af?.endLine, 10) || startLine);
      const category = ALLOWED_CATEGORIES.has(af?.category) ? af.category : "misconfiguration";
      const severity = ["critical", "high", "medium", "low"].includes(af?.severity)
        ? af.severity
        : "medium";

      const validation = await validateFindingCandidate({
        finding: { filePath, startLine, endLine, suggestedCode: af?.suggestedCode || "" },
        fileContent,
        patchText: "",
        declaredDeps,
      });

      // If startLine/endLine wasn't even valid lines in real source file, skip hallucinated finding
      if (validation.validationStatus === "rejected" && !validation.originalCode) {
        continue;
      }

      const safePatch =
        validation.validationStatus === "verified"
          ? String(validation.sanitizedSuggestedCode ?? af?.suggestedCode ?? "")
          : "";
      const title = String(af?.title || "Security finding").slice(0, 160);

      addCandidate({
        fingerprint: buildFingerprint(projectId, filePath, category, title.toLowerCase()),
        severity,
        category,
        detectionMethod: "deep_multi_file_ai",
        title,
        filePath,
        startLine,
        endLine,
        relatedFiles: (Array.isArray(af?.relatedFiles) && af.relatedFiles.length > 0
          ? af.relatedFiles
          : [filePath]
        ).slice(0, 8),
        callChain: (Array.isArray(af?.callChain) ? af.callChain : [`${filePath}:${startLine}-${endLine}`]).slice(0, 10),
        description: String(af?.description || "").slice(0, 1800),
        attackVector: String(af?.attackVector || "").slice(0, 900),
        remediation: String(af?.remediation || "").slice(0, 900),
        originalCode: validation.originalCode,
        suggestedCode: safePatch,
        validationStatus: safePatch ? "verified" : "unverified",
        validationChecks: validation.validationChecks || [],
      });
    }

    const detectedList = Array.from(validatedFindingsMap.values());
    const detectedFingerprints = new Set(detectedList.map((f) => f.fingerprint));

    // Reconcile against persistent SecurityVulnerability collection for this project + environment
    const existingAll = await SecurityVulnerability.find({
      projectId,
      environment: scan.environment,
    });
    const existingByFp = new Map(existingAll.map((doc) => [doc.fingerprint, doc]));

    let newCount = 0;
    let existingOpenCount = 0;
    let resolvedCount = 0;

    for (const f of detectedList) {
      const prev = existingByFp.get(f.fingerprint);
      if (prev) {
        if (prev.status === "ignored") continue;
        const wasFixed = prev.status === "fixed";
        prev.status = "open";
        prev.severity = f.severity;
        prev.branch = scan.branch;
        prev.startLine = f.startLine;
        prev.endLine = f.endLine;
        prev.relatedFiles = f.relatedFiles;
        prev.callChain = f.callChain;
        prev.description = f.description;
        prev.attackVector = f.attackVector;
        prev.remediation = f.remediation;
        prev.originalCode = f.originalCode;
        prev.suggestedCode = f.suggestedCode;
        prev.validationStatus = f.validationStatus;
        prev.validationChecks = f.validationChecks;
        prev.cveId = f.cveId || null;
        prev.fixedVersion = f.fixedVersion || null;
        prev.lastSeenScanId = scan._id;
        prev.resolvedAt = null;
        prev.resolvedInScanId = null;
        prev.seenCount = (prev.seenCount || 1) + 1;
        await prev.save();
        if (wasFixed) newCount += 1;
        else existingOpenCount += 1;
      } else {
        await SecurityVulnerability.create({
          userId,
          projectId,
          environment: scan.environment,
          branch: scan.branch,
          ...f,
          status: "open",
          firstSeenScanId: scan._id,
          lastSeenScanId: scan._id,
          seenCount: 1,
        });
        newCount += 1;
      }
    }

    // Automatically close open findings that are no longer detected in this scan
    const now = new Date();
    for (const doc of existingAll) {
      if (doc.status === "open" && !detectedFingerprints.has(doc.fingerprint)) {
        doc.status = "fixed";
        doc.resolvedAt = now;
        doc.resolvedInScanId = scan._id;
        await doc.save();
        resolvedCount += 1;
      }
    }

    const severityCounts = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const f of detectedList) {
      if (severityCounts[f.severity] !== undefined) severityCounts[f.severity] += 1;
    }

    const penalty =
      severityCounts.critical * 25 +
      severityCounts.high * 14 +
      severityCounts.medium * 6 +
      severityCounts.low * 2;
    const securityScore = Math.max(0, Math.min(100, 100 - penalty));

    scan.status = "completed";
    scan.currentPhase = "Scan complete";
    scan.severityCounts = severityCounts;
    scan.newFindingsCount = newCount;
    scan.existingOpenCount = existingOpenCount;
    scan.resolvedFindingsCount = resolvedCount;
    scan.securityScore = securityScore;
    scan.tokensUsed = totalTokens;
    scan.modelUsed = modelUsed;
    scan.durationMs = Date.now() - startedAt;
    scan.executiveSummary =
      detectedList.length === 0
        ? `Analyzed ${filesMap.size} files and ${osvResult.dependenciesCheckedCount} dependencies across ${bundles.length} cross-file traces. Zero open security vulnerabilities detected.`
        : `Analyzed ${filesMap.size} files, ${osvResult.dependenciesCheckedCount} dependencies, and ${bundles.length} cross-file traces. Found ${detectedList.length} finding(s) (${severityCounts.critical} critical, ${severityCounts.high} high, ${severityCounts.medium} medium, ${severityCounts.low} low)${resolvedCount > 0 ? ` and verified ${resolvedCount} previous finding(s) fixed` : ""}.`;

    if (publishGithubStatus) {
      try {
        const hasBlockers = severityCounts.critical > 0 || severityCounts.high > 0;
        await github.createCommitStatus(owner, repo, scan.commitSha, {
          state: hasBlockers ? "failure" : "success",
          context: "DeployAI Security Scan",
          description: hasBlockers
            ? `${severityCounts.critical} critical, ${severityCounts.high} high vulnerability finding(s)`
            : `Passed (${detectedList.length} non-blocking note(s), Score ${securityScore}/100)`,
        });
        scan.reportPublishedToGithub = true;
      } catch (statusErr) {
        console.warn("[SecurityScan] Failed publishing GitHub commit status:", statusErr.message);
      }
    }

    await scan.save();

    if (totalTokens > 0 || bundles.length > 0) {
      await AiUsage.create({
        userId,
        projectId,
        feature: "security_scan",
        model: modelUsed || "gemini-2.5-flash",
        tokensUsed: totalTokens,
      }).catch(() => {});
    }

    return scan;
  } catch (err) {
    scan.status = "failed";
    scan.currentPhase = "Scan failed";
    scan.errorMessage = err.message;
    scan.durationMs = Date.now() - startedAt;
    await scan.save();
    throw err;
  }
}

export async function createFixPrForVulnerability({ projectId, userId, vulnerabilityId }) {
  const vuln = await SecurityVulnerability.findOne({ _id: vulnerabilityId, projectId, userId });
  if (!vuln) throw new Error("Vulnerability not found.");
  if (!vuln.suggestedCode) {
    throw new Error("This finding does not have an automated code patch ready yet (review remediation steps).");
  }
  if (vuln.appliedPrUrl) {
    return { prUrl: vuln.appliedPrUrl, alreadyExists: true };
  }

  const project = await Project.findOne({ _id: projectId, userId });
  if (!project) throw new Error("Project not found.");
  const { owner, repo } = extractOwnerAndRepo(project);
  const token = await resolveGithubTokenForUser(userId);
  const github = new GitHubService(token);

  const baseBranch = vuln.branch || project.selectedBranch || (await github.getDefaultBranch(owner, repo));
  const baseSha = await github.getBranchSha(owner, repo, baseBranch);
  const meta = await github.getFileContentMeta(owner, repo, vuln.filePath, baseBranch);
  if (!meta?.content) throw new Error(`Could not load ${vuln.filePath} from ${baseBranch}`);

  const lines = meta.content.split(/\r?\n/);
  const updatedContent = [
    ...lines.slice(0, vuln.startLine - 1),
    ...vuln.suggestedCode.split(/\r?\n/),
    ...lines.slice(vuln.endLine),
  ].join("\n");

  const fixBranch = `deployai-security/fix-${vuln.fingerprint.slice(0, 8)}-${Date.now().toString(36).slice(-4)}`;
  await github.createBranch(owner, repo, fixBranch, baseSha);
  await github.createOrUpdateFile(
    owner,
    repo,
    vuln.filePath,
    `security(${vuln.category}): ${vuln.title}`,
    updatedContent,
    meta.sha,
    fixBranch
  );

  const pr = await github.createPullRequest(
    owner,
    repo,
    `DeployAI Security Fix: ${vuln.title}`,
    `### Validated Security Remediation\n- **Severity**: \`${vuln.severity.toUpperCase()}\`\n- **Category**: \`${vuln.category}\`\n- **Location**: \`${vuln.filePath}:${vuln.startLine}-${vuln.endLine}\`\n\n**Description**: ${vuln.description}\n\n**Attack Vector**: ${vuln.attackVector || "N/A"}\n\n**Call Chain**:\n${(vuln.callChain || []).map((c) => `- \`${c}\``).join("\n")}`,
    fixBranch,
    baseBranch
  );

  vuln.appliedPrUrl = pr.html_url;
  await vuln.save();

  await FixPullRequest.create({
    userId,
    projectId,
    provider: "github",
    status: "pr_created",
    fixType: `security_${vuln.category}`,
    branchName: fixBranch,
    pullRequestUrl: pr.html_url,
    pullRequestNumber: pr.number,
    filesChanged: [vuln.filePath],
  }).catch(() => {});

  return { prUrl: pr.html_url, prNumber: pr.number };
}
