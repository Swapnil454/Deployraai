import crypto from "crypto";
import path from "path";
import pLimit from "p-limit";
import { GoogleGenerativeAI } from "@google/generative-ai";
import Project from "../models/Project.js";
import User from "../models/User.js";
import ConnectedAccount from "../models/ConnectedAccount.js";
import AgentReview from "../models/AgentReview.js";
import AgentConfig from "../models/AgentConfig.js";
import FixPullRequest from "../models/FixPullRequest.js";
import AiUsage from "../models/AiUsage.js";
import { GitHubService } from "./providers/github.service.js";
import { decryptSecret } from "../utils/encryption.js";
import { validateFindingCandidate } from "./agentPatchValidator.service.js";

const reviewConcurrencyLimit = pLimit(2);

const SKIP_FILE_PATTERNS = [
  /package-lock\.json$/i,
  /yarn\.lock$/i,
  /pnpm-lock\.yaml$/i,
  /\.min\.(js|css)$/i,
  /\.(png|jpg|jpeg|gif|svg|ico|webp|woff2?|ttf|eot|pdf|zip)$/i,
  /(^|\/)(dist|build|\.next|node_modules|vendor)\//i,
];

const MAX_FILES_PER_REVIEW = 18;
const MAX_DIFF_CHARS_TOTAL = 95000;
const MAX_FILE_CHARS = 18000;

export async function resolveGithubTokenForUser(userId) {
  const connected = await ConnectedAccount.findOne({
    userId,
    provider: "github",
    status: "connected",
  });
  if (connected?.accessTokenEncrypted) {
    const token = decryptSecret(connected.accessTokenEncrypted);
    if (token) return token;
  }
  const user = await User.findById(userId).select("githubAccessTokenEncrypted");
  if (user?.githubAccessTokenEncrypted) {
    const token = decryptSecret(user.githubAccessTokenEncrypted);
    if (token) return token;
  }
  throw new Error("GitHub account is not connected. Connect GitHub in Settings first.");
}

export function extractOwnerAndRepo(project) {
  let owner = project?.repoOwner;
  let repo = project?.repoName;
  if ((!owner || !repo) && project?.repoFullName) {
    const parts = project.repoFullName.split("/");
    owner = parts[0];
    repo = parts[1];
  }
  if (!owner || !repo) {
    throw new Error("Project repository owner/name is missing.");
  }
  return { owner, repo };
}

function shouldReviewFile(file) {
  if (!file?.filename) return false;
  if (file.status === "removed") return false;
  if (!file.patch) return false;
  return !SKIP_FILE_PATTERNS.some((rx) => rx.test(file.filename));
}

function detectFrameworkFromDeps(declaredDeps, project) {
  const hints = [];
  if (declaredDeps.has("next")) hints.push("Next.js");
  else if (declaredDeps.has("react")) hints.push("React");
  else if (declaredDeps.has("vue")) hints.push("Vue");
  else if (declaredDeps.has("nuxt")) hints.push("Nuxt");

  if (declaredDeps.has("express")) hints.push("Express");
  else if (declaredDeps.has("fastify")) hints.push("Fastify");
  else if (declaredDeps.has("@nestjs/core")) hints.push("NestJS");

  if (hints.length > 0) return hints.join(" + ");
  if (project?.configuration?.frontendPlatform && project.configuration.frontendPlatform !== "none") {
    return project.configuration.frontendPlatform;
  }
  return "Full-Stack";
}

function parseJsonResponse(rawText) {
  let cleaned = String(rawText || "").trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  }
  return JSON.parse(cleaned);
}

async function runGeminiReviewPrompt(prompt) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const models = ["gemini-2.5-flash", "gemini-2.0-flash"];
  let lastErr = null;

  for (const modelName of models) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.15,
        },
      });
      const result = await model.generateContent(prompt, {
        signal: AbortSignal.timeout(45000),
      });
      const text = result.response.text();
      const usage = result.response.usageMetadata || {};
      const parsed = parseJsonResponse(text);
      return {
        parsed,
        modelUsed: modelName,
        totalTokens: Number(usage.totalTokenCount || 0),
        promptTokens: Number(usage.promptTokenCount || 0),
        completionTokens: Number(usage.candidatesTokenCount || 0),
      };
    } catch (err) {
      lastErr = err;
      if (err?.name === "AbortError" || err?.name === "TimeoutError") {
        throw new Error(`AI review timed out on ${modelName}`);
      }
    }
  }
  throw lastErr || new Error("All Gemini models failed during PR review");
}

function buildNumberedLinesContext(content) {
  const lines = String(content || "").split(/\r?\n/);
  const truncated = lines.slice(0, 650);
  return truncated.map((l, idx) => `${idx + 1}: ${l}`).join("\n").slice(0, MAX_FILE_CHARS);
}

/**
 * Posts verified findings inline to GitHub Pull Request Review API.
 */
export async function postReviewToGithub({ projectId, userId, reviewId }) {
  const review = await AgentReview.findOne({ _id: reviewId, projectId, userId });
  if (!review) throw new Error("Review record not found.");
  const project = await Project.findOne({ _id: projectId, userId });
  if (!project) throw new Error("Project not found.");

  const { owner, repo } = extractOwnerAndRepo(project);
  const token = await resolveGithubTokenForUser(userId);
  const github = new GitHubService(token);

  const postable = (review.findings || []).filter(
    (f) => f.validationStatus === "verified" && !f.postedToGithub
  );

  const inlineComments = postable
    .filter((f) => f.startLine >= 1 && f.endLine >= f.startLine)
    .map((f) => {
      const suggestionBlock = f.suggestedCode
        ? `\n\n\`\`\`suggestion\n${f.suggestedCode}\n\`\`\``
        : "";
      const comment = {
        path: f.filePath,
        side: "RIGHT",
        line: f.endLine,
        body: `**[DeployAI Agent · ${f.severity.toUpperCase()} · ${f.category}]** ${f.title}\n\n${f.explanation}${suggestionBlock}\n\n*Validated checks: ${(f.validationChecks || []).join(", ") || "Anchor + Syntax verified"}*`,
      };
      if (f.endLine > f.startLine) {
        comment.start_line = f.startLine;
        comment.start_side = "RIGHT";
      }
      return comment;
    });

  const verdictText =
    review.verdict === "changes_requested"
      ? "Changes Requested"
      : review.verdict === "needs_attention"
        ? "Needs Attention"
        : "Safe to Merge";

  const auditLines = (review.auditChecks || []).map(
    (c) => `- **${c.category}**: \`${String(c.status || "pass").toUpperCase()}\` — ${c.detail}`
  );
  const fileLines = (review.fileWalkthrough || [])
    .slice(0, 10)
    .map((fw) => `- \`${fw.filePath}\` (${fw.changeType}): ${fw.summary}`);

  const summaryBody = [
    `### DeployAI Agent Code Review · ${verdictText}`,
    review.summary || `Analyzed **${review.filesAnalyzedCount}** files (${review.frameworkDetected}).`,
    `- **Stack**: ${review.frameworkDetected || "Full-Stack"} · **Risk Score**: \`${review.riskScore}/100\` · **Validated Suggestions**: ${postable.length}`,
    review.architectureImpact ? `\n**Architecture & Runtime Impact**\n${review.architectureImpact}` : "",
    auditLines.length > 0 ? `\n**Engineering Audit Checklist**\n${auditLines.join("\n")}` : "",
    fileLines.length > 0 ? `\n**File-by-File Walkthrough**\n${fileLines.join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  let ghReviewRes;
  try {
    ghReviewRes = await github.createPullRequestReview(owner, repo, review.prNumber, {
      body: summaryBody,
      commitId: review.headSha,
      event: "COMMENT",
      comments: inlineComments,
    });
  } catch (err) {
    // Fallback to single PR summary comment if any inline hunk line mismatches GitHub side mapping
    if (err.response?.status === 422 && inlineComments.length > 0) {
      ghReviewRes = await github.createPullRequestReview(owner, repo, review.prNumber, {
        body: summaryBody,
        commitId: review.headSha,
        event: "COMMENT",
        comments: [],
      });
    } else {
      throw err;
    }
  }

  for (const f of postable) {
    f.postedToGithub = true;
  }
  review.postedReviewUrl = ghReviewRes?.html_url || review.prUrl;
  review.postedToGithubAt = new Date();
  await review.save();

  return review;
}

/**
 * Runs a deep, concurrency-limited, patch-validated AI review on a GitHub PR.
 */
export async function executePrCodeReview({
  userId,
  projectId,
  prNumber,
  triggerSource = "manual",
  force = false,
  autoPostToGithub = false,
}) {
  return reviewConcurrencyLimit(async () => {
    const startedAt = Date.now();
    const project = await Project.findOne({ _id: projectId, userId });
    if (!project) throw new Error("Project not found or access denied.");

    const { owner, repo } = extractOwnerAndRepo(project);
    const token = await resolveGithubTokenForUser(userId);
    const github = new GitHubService(token);

    const pr = await github.getPullRequest(owner, repo, prNumber);
    const headSha = pr?.head?.sha;
    if (!headSha) throw new Error("PR head commit SHA could not be resolved.");

    const prState = pr.merged_at ? "merged" : pr.state === "closed" ? "closed" : "open";

    if (!force) {
      const existing = await AgentReview.findOne({ projectId, prNumber, headSha });
      if (existing && existing.status === "completed") {
        return existing;
      }
    }

    let reviewDoc = await AgentReview.findOneAndUpdate(
      { projectId, prNumber, headSha },
      {
        $set: {
          userId,
          projectId,
          repoFullName: `${owner}/${repo}`,
          prNumber,
          prTitle: pr.title || `PR #${prNumber}`,
          prUrl: pr.html_url,
          prState,
          authorLogin: pr.user?.login || "unknown",
          authorAvatarUrl: pr.user?.avatar_url || "",
          headBranch: pr.head?.ref || "",
          baseBranch: pr.base?.ref || "",
          triggerSource,
          status: "analyzing",
          errorMessage: null,
        },
      },
      { upsert: true, new: true }
    );

    try {
      const config = await AgentConfig.findOne({ projectId }).lean();
      const reviewFocus = config?.reviewFocus?.length
        ? config.reviewFocus
        : ["security", "bug", "framework", "env"];

      // Gather declared package dependencies (root + optional subdirs)
      const declaredDeps = new Set();
      for (const pkgPath of [
        "package.json",
        `${(project.configuration?.frontendRoot || "").replace(/^\/+|\/+$/g, "")}/package.json`.replace(/^\//, ""),
        `${(project.configuration?.backendRoot || "").replace(/^\/+|\/+$/g, "")}/package.json`.replace(/^\//, ""),
      ]) {
        if (!pkgPath) continue;
        const pkgFile = await github.getFileContentMeta(owner, repo, pkgPath, headSha).catch(() => null);
        if (pkgFile?.content) {
          try {
            const parsedPkg = JSON.parse(pkgFile.content);
            for (const depMap of [parsedPkg.dependencies, parsedPkg.devDependencies, parsedPkg.peerDependencies]) {
              if (depMap && typeof depMap === "object") {
                Object.keys(depMap).forEach((k) => declaredDeps.add(k));
              }
            }
          } catch {}
        }
      }

      const frameworkDetected = detectFrameworkFromDeps(declaredDeps, project);

      // Fetch PR changed files & bound budget cleanly
      const allPrFiles = await github.getPullRequestFiles(owner, repo, prNumber);
      const reviewFiles = allPrFiles.filter(shouldReviewFile).slice(0, MAX_FILES_PER_REVIEW);

      if (reviewFiles.length === 0) {
        reviewDoc.status = "completed";
        reviewDoc.frameworkDetected = frameworkDetected;
        reviewDoc.summary = "No reviewable source code changes found in this pull request.";
        reviewDoc.riskScore = 0;
        reviewDoc.filesAnalyzedCount = 0;
        reviewDoc.findings = [];
        reviewDoc.durationMs = Date.now() - startedAt;
        await reviewDoc.save();
        return reviewDoc;
      }

      const fileMap = new Map();
      let charBudget = 0;
      const fileSections = [];

      for (const file of reviewFiles) {
        if (charBudget >= MAX_DIFF_CHARS_TOTAL) break;
        const meta = await github.getFileContentMeta(owner, repo, file.filename, headSha).catch(() => null);
        const content = meta?.content || "";
        fileMap.set(file.filename, {
          content,
          patch: file.patch || "",
        });

        const numberedContent = content ? buildNumberedLinesContext(content) : "(file unavailable)";
        const block = [
          `=== FILE: ${file.filename} (status: ${file.status}, +${file.additions}/-${file.deletions}) ===`,
          `--- DIFF HUNK ---`,
          file.patch.slice(0, 12000),
          `--- HEAD SOURCE (LINE-NUMBERED) ---`,
          numberedContent,
        ].join("\n");

        charBudget += block.length;
        fileSections.push(block);
      }

      // Env variable KEYS only (NEVER decrypt secret values!)
      const envKeysSummary = {
        frontend: (project.configuration?.envVariables?.frontend || []).map((e) => e.key),
        backend: (project.configuration?.envVariables?.backend || []).map((e) => e.key),
        shared: (project.configuration?.envVariables?.shared || []).map((e) => e.key),
      };

      const prompt = `You are a Principal Security, Systems Architecture & Full-Stack Code Review Agent (DeployAI Agent).
Perform an exhaustive, deep technical code review of Pull Request #${prNumber} ("${pr.title}") merging "${pr.head?.ref}" -> "${pr.base?.ref}" in ${owner}/${repo}.
Detected Stack: ${frameworkDetected}
Review Focus Areas: ${reviewFocus.join(", ")}
Configured DeployAI Env Variable KEYS (values omitted for security): ${JSON.stringify(envKeysSummary)}
Declared npm Dependencies: ${Array.from(declaredDeps).slice(0, 120).join(", ") || "unknown"}

STRICT REVIEW RULES:
1. Deliver a thorough engineering analysis covering EVERY analyzed file: exact symbols/components/dependencies changed, side effects, initialization behavior, error handling, SSR/CSR boundaries, runtime/bundle overhead, and deployment safety.
2. Perform a concrete 5-category Audit Checklist:
   - "Security & Auth" (AuthZ/IDOR, input sanitization, secrets/tokens, origin/CORS/XSS)
   - "Framework & Lifecycle" (Next.js/React hydration/hooks, Express/API lifecycle, provider wrapping)
   - "Error Handling & Resilience" (uncaught rejections, missing fallbacks, edge cases)
   - "Env & Config" (missing env keys vs Configured DeployAI Env Keys, hardcoded endpoints, prod readiness)
   - "Performance & Memory" (bundle size, render loops, DB queries, unbounded buffers/timers)
3. Inspect carefully for concrete code improvements or potential bugs (even subtle ones: missing fallback checks, missing env guards, brittle defaults, error boundaries, hardcoded URLs, unguarded optional chaining) and provide validated, exact line-anchored patches in "findings".
4. For every item in "findings":
   - "filePath" MUST exactly match a reviewed file path below.
   - "startLine"/"endLine" MUST match the LINE-NUMBERED head source lines inside or immediately adjacent to the DIFF HUNK.
   - "suggestedCode" MUST be the exact valid replacement lines for startLine..endLine (zero markdown fences, zero undeclared imports). If purely advisory without code replacement, leave "suggestedCode": "".

FILES & DIFFS:
${fileSections.join("\n\n")}

Respond ONLY with valid JSON matching this schema:
{
  "verdict": "safe_to_merge|needs_attention|changes_requested",
  "summary": "3-5 sentence thorough technical summary of what this PR changes, why it matters, and overall risk verdict.",
  "architectureImpact": "2-4 sentence deep dive into architectural impact, runtime overhead, bundle/SSR implications, and integration boundaries.",
  "riskScore": 0,
  "riskBreakdown": {
    "security": 0,
    "reliability": 0,
    "performance": 0,
    "maintainability": 0
  },
  "auditChecks": [
    {
      "category": "Security & Auth",
      "status": "pass|warning|fail",
      "detail": "Specific evidence-backed observation citing exact files/symbols"
    }
  ],
  "fileWalkthrough": [
    {
      "filePath": "exact/path/to/file.js",
      "changeType": "added|modified|renamed",
      "status": "clean|note|warning|risk",
      "summary": "Detailed 1-2 sentence breakdown of what changed in this file",
      "keyChanges": ["Bullet 1 mentioning exact symbol/config", "Bullet 2"],
      "riskNotes": "Any edge cases or deployment notes for this file (or empty string)"
    }
  ],
  "testingRecommendations": [
    "Concrete test or verification command/scenario 1",
    "Concrete verification scenario 2"
  ],
  "findings": [
    {
      "filePath": "exact/path/to/file.ts",
      "startLine": 27,
      "endLine": 31,
      "severity": "critical|high|medium|low",
      "category": "security|bug|framework|performance|env",
      "title": "Short issue title",
      "explanation": "Detailed technical explanation of the issue/improvement and why this change is safer",
      "suggestedCode": "exact replacement lines without markdown fences"
    }
  ]
}`;

      const aiResult = await runGeminiReviewPrompt(prompt);
      const rawFindings = Array.isArray(aiResult.parsed?.findings) ? aiResult.parsed.findings : [];

      const validatedFindings = [];
      let rejectedCount = 0;

      for (const candidate of rawFindings.slice(0, 15)) {
        const fileEntry = fileMap.get(candidate?.filePath);
        if (!fileEntry) {
          rejectedCount += 1;
          continue;
        }
        const validation = await validateFindingCandidate({
          finding: candidate,
          fileContent: fileEntry.content,
          patchText: fileEntry.patch,
          declaredDeps,
        });

        if (validation.validationStatus === "rejected") {
          rejectedCount += 1;
          continue;
        }

        const sev = ["critical", "high", "medium", "low"].includes(candidate.severity)
          ? candidate.severity
          : "medium";
        const cat = ["security", "bug", "framework", "performance", "env"].includes(candidate.category)
          ? candidate.category
          : "bug";

        validatedFindings.push({
          findingId: crypto.randomBytes(6).toString("hex"),
          filePath: candidate.filePath,
          startLine: Number.parseInt(candidate.startLine, 10),
          endLine: Number.parseInt(candidate.endLine || candidate.startLine, 10),
          severity: sev,
          category: cat,
          title: String(candidate.title || "Code improvement").slice(0, 140),
          explanation: String(candidate.explanation || "").slice(0, 1200),
          originalCode: validation.originalCode,
          suggestedCode:
            typeof validation.sanitizedSuggestedCode === "string"
              ? validation.sanitizedSuggestedCode
              : typeof candidate.suggestedCode === "string"
                ? candidate.suggestedCode
                : "",
          diffPreview: validation.diffPreview,
          validationStatus: validation.validationStatus,
          validationChecks: validation.validationChecks,
          validationDetails: validation.validationDetails,
          postedToGithub: false,
        });
      }

      const clampScore = (v) => Math.max(0, Math.min(100, Number(v || 0)));
      const rawVerdict = aiResult.parsed?.verdict;
      const verdict = ["safe_to_merge", "needs_attention", "changes_requested"].includes(rawVerdict)
        ? rawVerdict
        : "safe_to_merge";

      const rawBreakdown = aiResult.parsed?.riskBreakdown || {};
      const auditChecks = (Array.isArray(aiResult.parsed?.auditChecks) ? aiResult.parsed.auditChecks : [])
        .slice(0, 8)
        .map((c) => ({
          category: String(c?.category || "Audit").slice(0, 60),
          status: ["pass", "warning", "fail"].includes(c?.status) ? c.status : "pass",
          detail: String(c?.detail || "").slice(0, 500),
        }));

      const fileWalkthrough = (Array.isArray(aiResult.parsed?.fileWalkthrough) ? aiResult.parsed.fileWalkthrough : [])
        .slice(0, MAX_FILES_PER_REVIEW)
        .map((fw) => ({
          filePath: String(fw?.filePath || "").slice(0, 260),
          changeType: String(fw?.changeType || "modified").slice(0, 30),
          status: ["clean", "note", "warning", "risk"].includes(fw?.status) ? fw.status : "clean",
          summary: String(fw?.summary || "").slice(0, 600),
          keyChanges: (Array.isArray(fw?.keyChanges) ? fw.keyChanges : []).slice(0, 6).map((k) => String(k).slice(0, 220)),
          riskNotes: String(fw?.riskNotes || "").slice(0, 400),
        }));

      const testingRecommendations = (
        Array.isArray(aiResult.parsed?.testingRecommendations) ? aiResult.parsed.testingRecommendations : []
      )
        .slice(0, 8)
        .map((t) => String(t).slice(0, 260));

      reviewDoc.status = "completed";
      reviewDoc.frameworkDetected = frameworkDetected;
      reviewDoc.verdict = verdict;
      reviewDoc.summary = String(aiResult.parsed?.summary || "PR review completed.").slice(0, 2400);
      reviewDoc.architectureImpact = String(aiResult.parsed?.architectureImpact || "").slice(0, 1800);
      reviewDoc.riskScore = clampScore(aiResult.parsed?.riskScore);
      reviewDoc.riskBreakdown = {
        security: clampScore(rawBreakdown.security),
        reliability: clampScore(rawBreakdown.reliability),
        performance: clampScore(rawBreakdown.performance),
        maintainability: clampScore(rawBreakdown.maintainability),
      };
      reviewDoc.auditChecks = auditChecks;
      reviewDoc.fileWalkthrough = fileWalkthrough;
      reviewDoc.testingRecommendations = testingRecommendations;
      reviewDoc.filesAnalyzedCount = fileMap.size;
      reviewDoc.findings = validatedFindings;
      reviewDoc.rejectedFindingsCount = rejectedCount;
      reviewDoc.tokensUsed = aiResult.totalTokens;
      reviewDoc.modelUsed = aiResult.modelUsed;
      reviewDoc.durationMs = Date.now() - startedAt;
      await reviewDoc.save();

      await AiUsage.create({
        userId,
        projectId,
        feature: "pr_code_review",
        model: aiResult.modelUsed,
        tokensUsed: aiResult.totalTokens,
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
      }).catch(() => {});

      const shouldAutoPost = Boolean(autoPostToGithub || config?.autoPostToGithub);
      if (shouldAutoPost) {
        await postReviewToGithub({ projectId, userId, reviewId: reviewDoc._id }).catch((postErr) => {
          console.warn("[AgentReview] Failed auto-posting to GitHub:", postErr.message);
        });
        reviewDoc = await AgentReview.findById(reviewDoc._id);
      }

      return reviewDoc;
    } catch (err) {
      reviewDoc.status = "failed";
      reviewDoc.errorMessage = err.message;
      reviewDoc.durationMs = Date.now() - startedAt;
      await reviewDoc.save();
      throw err;
    }
  });
}

/**
 * Creates a real Fix PR on GitHub applying a verified finding's suggestedCode cleanly onto a fix branch.
 */
export async function createFixPrForFinding({ projectId, userId, reviewId, findingId }) {
  const review = await AgentReview.findOne({ _id: reviewId, projectId, userId });
  if (!review) throw new Error("Review not found.");
  const finding = (review.findings || []).find((f) => f.findingId === findingId);
  if (!finding) throw new Error("Finding not found.");
  if (!finding.suggestedCode) throw new Error("This finding has no automated code patch.");

  if (finding.appliedPrUrl) {
    return { prUrl: finding.appliedPrUrl, alreadyExists: true };
  }

  const project = await Project.findOne({ _id: projectId, userId });
  if (!project) throw new Error("Project not found.");
  const { owner, repo } = extractOwnerAndRepo(project);
  const token = await resolveGithubTokenForUser(userId);
  const github = new GitHubService(token);

  const targetBranch = review.headBranch || (await github.getDefaultBranch(owner, repo));
  const targetSha = await github.getBranchSha(owner, repo, targetBranch);

  const meta = await github.getFileContentMeta(owner, repo, finding.filePath, targetBranch);
  if (!meta?.content) throw new Error(`Could not load ${finding.filePath} from branch ${targetBranch}`);

  const lines = meta.content.split(/\r?\n/);
  const updatedContent = [
    ...lines.slice(0, finding.startLine - 1),
    ...finding.suggestedCode.split(/\r?\n/),
    ...lines.slice(finding.endLine),
  ].join("\n");

  const fixBranch = `deployai-agent/fix-${review.prNumber}-${finding.findingId}`;
  await github.createBranch(owner, repo, fixBranch, targetSha);
  await github.createOrUpdateFile(
    owner,
    repo,
    finding.filePath,
    `fix(${finding.category}): ${finding.title}`,
    updatedContent,
    meta.sha,
    fixBranch
  );

  const newPr = await github.createPullRequest(
    owner,
    repo,
    `DeployAI Agent Fix: ${finding.title}`,
    `### Validated Agent Fix\nTargeted PR #${review.prNumber} (\`${finding.filePath}:${finding.startLine}-${finding.endLine}\`)\n\n**Issue (${finding.severity.toUpperCase()})**: ${finding.explanation}\n\n**Checks**: ${(finding.validationChecks || []).join(", ") || "Validated"}`,
    fixBranch,
    targetBranch
  );

  finding.appliedPrUrl = newPr.html_url;
  await review.save();

  await FixPullRequest.create({
    userId,
    projectId,
    provider: "github",
    status: "pr_created",
    fixType: `agent_${finding.category}_fix`,
    branchName: fixBranch,
    pullRequestUrl: newPr.html_url,
    pullRequestNumber: newPr.number,
    filesChanged: [finding.filePath],
  }).catch(() => {});

  return { prUrl: newPr.html_url, prNumber: newPr.number };
}
