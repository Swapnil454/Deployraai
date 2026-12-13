import crypto from "crypto";
import mongoose from "mongoose";
import pLimit from "p-limit";
import Project from "../models/Project.js";
import AgentReview from "../models/AgentReview.js";
import AgentConfig from "../models/AgentConfig.js";
import AgentChatThread from "../models/AgentChatThread.js";
import FixPullRequest from "../models/FixPullRequest.js";
import AiUsage from "../models/AiUsage.js";
import { GitHubService } from "../services/providers/github.service.js";
import { encryptSecret } from "../utils/encryption.js";
import {
  resolveGithubTokenForUser,
  extractOwnerAndRepo,
  executePrCodeReview,
  postReviewToGithub,
  createFixPrForFinding,
} from "../services/agentReviewEngine.service.js";
import { runAgentChatTurn } from "../services/agentChat.service.js";

const ghFetchLimit = pLimit(3);

function resolveWebhookUrl(req) {
  const base =
    process.env.BACKEND_PUBLIC_URL ||
    process.env.API_PUBLIC_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    `${req.protocol}://${req.get("host")}`;
  return `${String(base).replace(/\/+$/, "")}/api/webhooks/github`;
}

function isLocalHostname(urlStr) {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return true;
  }
}

export const listAgentCodeReviews = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { projectId, state = "all", search = "", author = "" } = req.query;

    const projectFilter = { userId };
    if (projectId) {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({ error: "Invalid projectId" });
      }
      projectFilter._id = projectId;
    }

    const projects = await Project.find(projectFilter)
      .select("_id repoName repoOwner repoFullName selectedBranch configuration.frontendPlatform configuration.backendPlatform")
      .sort({ updatedAt: -1 })
      .limit(projectId ? 1 : 8)
      .lean();

    // Load saved reviews + fix PRs in batch
    const projectIds = projects.map((p) => p._id);
    const [savedReviews, fixPrs, configs] = await Promise.all([
      AgentReview.find({ userId, projectId: { $in: projectIds } })
        .sort({ updatedAt: -1 })
        .lean(),
      FixPullRequest.find({ userId, projectId: { $in: projectIds } })
        .sort({ createdAt: -1 })
        .limit(40)
        .lean(),
      AgentConfig.find({ userId, projectId: { $in: projectIds } }).lean(),
    ]);

    const configByProject = new Map(configs.map((c) => [String(c.projectId), c]));
    const latestReviewMap = new Map();
    for (const r of savedReviews) {
      const k = `${String(r.projectId)}:${r.prNumber}`;
      if (!latestReviewMap.has(k)) {
        latestReviewMap.set(k, r);
      }
    }

    let githubConnected = true;
    let githubToken = null;
    try {
      githubToken = await resolveGithubTokenForUser(userId);
    } catch {
      githubConnected = false;
    }

    const items = [];
    const seenKeys = new Set();

    if (githubConnected && githubToken) {
      const github = new GitHubService(githubToken);
      const ghState = state === "open" ? "open" : state === "closed" ? "closed" : "all";

      await Promise.all(
        projects.map((proj) =>
          ghFetchLimit(async () => {
            try {
              const { owner, repo } = extractOwnerAndRepo(proj);
              const prs = await github.listPullRequests(owner, repo, ghState, 15, 1);
              for (const pr of prs) {
                const key = `${String(proj._id)}:${pr.number}`;
                seenKeys.add(key);
                const prState = pr.merged_at ? "merged" : pr.state === "closed" ? "closed" : "open";
                const existingReview = latestReviewMap.get(key) || null;
                items.push({
                  projectId: String(proj._id),
                  projectName: proj.repoName,
                  repoFullName: `${owner}/${repo}`,
                  prNumber: pr.number,
                  prTitle: pr.title,
                  prUrl: pr.html_url,
                  prState,
                  authorLogin: pr.user?.login || "unknown",
                  authorAvatarUrl: pr.user?.avatar_url || "",
                  headBranch: pr.head?.ref || "",
                  baseBranch: pr.base?.ref || "",
                  headSha: pr.head?.sha || "",
                  updatedAt: pr.updated_at || pr.created_at,
                  review: existingReview,
                  staleReview:
                    existingReview &&
                    pr.head?.sha &&
                    existingReview.headSha !== pr.head.sha,
                  autoReviewEnabled: Boolean(configByProject.get(String(proj._id))?.autoReviewEnabled),
                });
              }
            } catch (err) {
              console.warn(`[Agent] Failed fetching PRs for ${proj.repoName}:`, err.message);
            }
          })
        )
      );
    }

    // Include stored reviews not present in live GitHub window (or when offline)
    const projectMap = new Map(projects.map((p) => [String(p._id), p]));
    for (const r of savedReviews) {
      const k = `${String(r.projectId)}:${r.prNumber}`;
      if (seenKeys.has(k)) continue;
      if (state === "open" && r.prState !== "open") continue;
      if (state === "closed" && r.prState === "open") continue;
      const proj = projectMap.get(String(r.projectId));
      items.push({
        projectId: String(r.projectId),
        projectName: proj?.repoName || r.repoFullName?.split("/")[1] || "Project",
        repoFullName: r.repoFullName,
        prNumber: r.prNumber,
        prTitle: r.prTitle,
        prUrl: r.prUrl,
        prState: r.prState,
        authorLogin: r.authorLogin,
        authorAvatarUrl: r.authorAvatarUrl,
        headBranch: r.headBranch,
        baseBranch: r.baseBranch,
        headSha: r.headSha,
        updatedAt: r.updatedAt,
        review: r,
        staleReview: false,
        autoReviewEnabled: Boolean(configByProject.get(String(r.projectId))?.autoReviewEnabled),
      });
    }

    const q = String(search || "").trim().toLowerCase();
    const authorQ = String(author || "").trim().toLowerCase();

    const filtered = items
      .filter((item) => {
        if (state === "open" && item.prState !== "open") return false;
        if (state === "closed" && item.prState === "open") return false;
        if (authorQ && authorQ !== "all" && item.authorLogin.toLowerCase() !== authorQ) return false;
        if (q) {
          return (
            item.prTitle.toLowerCase().includes(q) ||
            item.projectName.toLowerCase().includes(q) ||
            String(item.prNumber).includes(q) ||
            item.authorLogin.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());

    const authors = [...new Set(items.map((i) => i.authorLogin).filter(Boolean))].sort();
    const verifiedFixesCount = savedReviews.reduce(
      (acc, r) => acc + (r.findings || []).filter((f) => f.validationStatus === "verified").length,
      0
    );

    res.json({
      githubConnected,
      summary: {
        openCount: items.filter((i) => i.prState === "open").length,
        closedCount: items.filter((i) => i.prState !== "open").length,
        reviewedCount: savedReviews.filter((r) => r.status === "completed").length,
        verifiedFindingsCount: verifiedFixesCount,
        fixPrsCount: fixPrs.length,
      },
      authors,
      items: filtered,
      recentFixPrs: fixPrs.slice(0, 10),
    });
  } catch (error) {
    console.error("[Agent] listCodeReviews error:", error.message);
    res.status(500).json({ error: "Failed to load code reviews" });
  }
};

export const triggerPrCodeReview = async (req, res) => {
  try {
    const { projectId } = req.params;
    const prNumber = Number.parseInt(req.body?.prNumber, 10);
    if (!mongoose.Types.ObjectId.isValid(projectId) || !Number.isInteger(prNumber) || prNumber <= 0) {
      return res.status(400).json({ error: "Valid projectId and prNumber are required" });
    }

    const review = await executePrCodeReview({
      userId: req.user.userId,
      projectId,
      prNumber,
      triggerSource: "manual",
      force: Boolean(req.body?.force),
      autoPostToGithub: Boolean(req.body?.autoPostToGithub),
    });

    res.json({ success: true, review });
  } catch (error) {
    console.error("[Agent] triggerPrCodeReview error:", error.message);
    res.status(500).json({ error: error.message || "Failed to review pull request" });
  }
};

export const postAgentReviewToGithub = async (req, res) => {
  try {
    const { projectId, reviewId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(projectId) || !mongoose.Types.ObjectId.isValid(reviewId)) {
      return res.status(400).json({ error: "Invalid projectId or reviewId" });
    }

    const review = await postReviewToGithub({
      projectId,
      userId: req.user.userId,
      reviewId,
    });
    res.json({ success: true, review });
  } catch (error) {
    console.error("[Agent] postToGithub error:", error.message);
    res.status(500).json({ error: error.message || "Failed to post review to GitHub" });
  }
};

export const applyReviewFindingFixPr = async (req, res) => {
  try {
    const { projectId, reviewId } = req.params;
    const { findingId } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(projectId) || !mongoose.Types.ObjectId.isValid(reviewId) || !findingId) {
      return res.status(400).json({ error: "Valid projectId, reviewId, and findingId are required" });
    }

    const result = await createFixPrForFinding({
      projectId,
      userId: req.user.userId,
      reviewId,
      findingId,
    });

    res.json({ success: true, ...result });
  } catch (error) {
    console.error("[Agent] applyFixPr error:", error.message);
    res.status(500).json({ error: error.message || "Failed to create Fix PR" });
  }
};

export const getAgentProjectConfig = async (req, res) => {
  try {
    const { projectId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({ error: "Invalid projectId" });
    }
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId })
      .select("_id repoName repoFullName")
      .lean();
    if (!project) return res.status(404).json({ error: "Project not found" });

    const config = await AgentConfig.findOne({ projectId, userId: req.user.userId })
      .select("-webhookSecretEncrypted")
      .lean();

    const webhookUrl = resolveWebhookUrl(req);
    res.json({
      project,
      webhookUrl,
      isLocalhost: isLocalHostname(webhookUrl),
      config: config || {
        autoReviewEnabled: false,
        autoPostToGithub: false,
        reviewFocus: ["security", "bug", "framework", "env"],
        githubWebhookId: null,
        lastWebhookEventAt: null,
      },
    });
  } catch (error) {
    console.error("[Agent] getConfig error:", error.message);
    res.status(500).json({ error: "Failed to load agent config" });
  }
};

export const updateAgentProjectConfig = async (req, res) => {
  try {
    const { projectId } = req.params;
    const userId = req.user.userId;
    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({ error: "Invalid projectId" });
    }

    const project = await Project.findOne({ _id: projectId, userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    let config = await AgentConfig.findOne({ projectId, userId });
    if (!config) {
      config = new AgentConfig({ userId, projectId });
    }

    const nextAutoReview =
      req.body?.autoReviewEnabled !== undefined ? Boolean(req.body.autoReviewEnabled) : config.autoReviewEnabled;
    const nextAutoPost =
      req.body?.autoPostToGithub !== undefined ? Boolean(req.body.autoPostToGithub) : config.autoPostToGithub;

    const ALLOWED_FOCUS = new Set(["security", "bug", "framework", "performance", "env"]);
    if (Array.isArray(req.body?.reviewFocus)) {
      const cleaned = [...new Set(req.body.reviewFocus.filter((f) => ALLOWED_FOCUS.has(f)))];
      if (cleaned.length > 0) config.reviewFocus = cleaned;
    }

    const webhookUrl = resolveWebhookUrl(req);
    let webhookStatus = "unchanged";
    let webhookWarning = null;

    if (nextAutoReview && !config.githubWebhookId) {
      if (isLocalHostname(webhookUrl)) {
        webhookStatus = "saved_localhost";
        webhookWarning =
          "Config saved. GitHub cannot deliver webhooks to localhost directly — deploy the backend (or set BACKEND_PUBLIC_URL) to auto-register the live webhook.";
      } else {
        try {
          const { owner, repo } = extractOwnerAndRepo(project);
          const token = await resolveGithubTokenForUser(userId);
          const github = new GitHubService(token);
          const secret = crypto.randomBytes(24).toString("hex");
          const hook = await github.createRepoWebhook(owner, repo, webhookUrl, secret, ["pull_request"]);
          config.githubWebhookId = hook.id;
          config.webhookSecretEncrypted = encryptSecret(secret);
          webhookStatus = "registered";
        } catch (hookErr) {
          webhookStatus = "warning";
          webhookWarning = `Saved auto-review setting, but GitHub webhook setup returned: ${hookErr.response?.data?.message || hookErr.message}`;
        }
      }
    } else if (!nextAutoReview && config.githubWebhookId) {
      try {
        const { owner, repo } = extractOwnerAndRepo(project);
        const token = await resolveGithubTokenForUser(userId);
        const github = new GitHubService(token);
        await github.deleteRepoWebhook(owner, repo, config.githubWebhookId);
      } catch {}
      config.githubWebhookId = null;
      config.webhookSecretEncrypted = null;
      webhookStatus = "removed";
    }

    config.autoReviewEnabled = nextAutoReview;
    config.autoPostToGithub = nextAutoPost;
    await config.save();

    res.json({
      success: true,
      webhookStatus,
      webhookWarning,
      webhookUrl,
      config: {
        autoReviewEnabled: config.autoReviewEnabled,
        autoPostToGithub: config.autoPostToGithub,
        reviewFocus: config.reviewFocus,
        githubWebhookId: config.githubWebhookId,
        lastWebhookEventAt: config.lastWebhookEventAt,
      },
    });
  } catch (error) {
    console.error("[Agent] updateConfig error:", error.message);
    res.status(500).json({ error: "Failed to update agent configuration" });
  }
};

export const getAgentUsageStats = async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user.userId);
    const { projectId } = req.query;
    const match = { userId };
    if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
      match.projectId = new mongoose.Types.ObjectId(projectId);
    }

    const usageMatch = { ...match, source: { $ne: "seed" } };
    const start14d = new Date();
    start14d.setUTCHours(0, 0, 0, 0);
    start14d.setUTCDate(start14d.getUTCDate() - 13);

    const [byFeature, dailyAgg, reviewStats, totalChatThreads, recentRuns, recentUsageEvents] = await Promise.all([
      AiUsage.aggregate([
        { $match: usageMatch },
        {
          $group: {
            _id: "$feature",
            runs: { $sum: 1 },
            tokens: { $sum: { $ifNull: ["$tokensUsed", 0] } },
            promptTokens: { $sum: { $ifNull: ["$promptTokens", 0] } },
            completionTokens: { $sum: { $ifNull: ["$completionTokens", 0] } },
            meteredRuns: {
              $sum: { $cond: [{ $gt: [{ $ifNull: ["$tokensUsed", 0] }, 0] }, 1, 0] },
            },
          },
        },
        { $sort: { tokens: -1, runs: -1 } },
      ]),
      AiUsage.aggregate([
        { $match: { ...usageMatch, createdAt: { $gte: start14d } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            runs: { $sum: 1 },
            tokens: { $sum: { $ifNull: ["$tokensUsed", 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      AgentReview.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            totalReviews: { $sum: 1 },
            rejectedFindings: { $sum: "$rejectedFindingsCount" },
            findingsList: { $push: "$findings" },
          },
        },
      ]),
      AgentChatThread.countDocuments(match),
      AgentReview.find(match)
        .select("prNumber prTitle repoFullName riskScore tokensUsed modelUsed durationMs status verdict createdAt")
        .sort({ createdAt: -1 })
        .limit(12)
        .lean(),
      AiUsage.find(usageMatch)
        .select("feature model tokensUsed projectId createdAt")
        .populate("projectId", "repoName")
        .sort({ createdAt: -1 })
        .limit(12)
        .lean(),
    ]);

    const dailyMap = new Map(dailyAgg.map((d) => [d._id, d]));
    const dailySeries = [];
    for (let i = 0; i < 14; i += 1) {
      const dt = new Date(start14d.getTime() + i * 24 * 60 * 60 * 1000);
      const iso = dt.toISOString().slice(0, 10);
      const found = dailyMap.get(iso);
      dailySeries.push({
        _id: iso,
        runs: found?.runs || 0,
        tokens: found?.tokens || 0,
      });
    }

    const revAgg = reviewStats[0] || { totalReviews: 0, rejectedFindings: 0, findingsList: [] };
    let verifiedCount = 0;
    let totalFindings = 0;
    for (const arr of revAgg.findingsList || []) {
      for (const f of arr || []) {
        totalFindings += 1;
        if (f.validationStatus === "verified") verifiedCount += 1;
      }
    }

    const totalTokens = byFeature.reduce((acc, f) => acc + (f.tokens || 0), 0);
    const totalRuns = byFeature.reduce((acc, f) => acc + (f.runs || 0), 0);
    const totalPromptTokens = byFeature.reduce((acc, f) => acc + (f.promptTokens || 0), 0);
    const totalCompletionTokens = byFeature.reduce((acc, f) => acc + (f.completionTokens || 0), 0);

    res.json({
      summary: {
        totalRuns,
        totalTokens,
        totalPromptTokens,
        totalCompletionTokens,
        totalReviews: revAgg.totalReviews,
        verifiedFindings: verifiedCount,
        totalFindings,
        rejectedHallucinations: revAgg.rejectedFindings,
        totalChatThreads,
      },
      byFeature,
      dailySeries,
      recentRuns,
      recentUsageEvents,
    });
  } catch (error) {
    console.error("[Agent] getUsageStats error:", error.message);
    res.status(500).json({ error: "Failed to load agent usage telemetry" });
  }
};

export const listAgentChatThreads = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { projectId, scope } = req.query;
    const filter = { userId };
    if (scope === "project" && projectId && mongoose.Types.ObjectId.isValid(projectId)) {
      filter.projectId = projectId;
    }

    const threads = await AgentChatThread.find(filter)
      .select("_id title projectId totalTokens lastMessageAt createdAt")
      .populate("projectId", "repoName")
      .sort({ lastMessageAt: -1 })
      .limit(40)
      .lean();

    res.json({ threads });
  } catch (error) {
    console.error("[Agent] listThreads error:", error.message);
    res.status(500).json({ error: "Failed to load chat threads" });
  }
};

export const getAgentChatThread = async (req, res) => {
  try {
    const { threadId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(threadId)) {
      return res.status(400).json({ error: "Invalid threadId" });
    }
    const thread = await AgentChatThread.findOne({ _id: threadId, userId: req.user.userId }).lean();
    if (!thread) return res.status(404).json({ error: "Thread not found" });
    res.json({ thread });
  } catch (error) {
    console.error("[Agent] getThread error:", error.message);
    res.status(500).json({ error: "Failed to load chat thread" });
  }
};

export const deleteAgentChatThread = async (req, res) => {
  try {
    const { threadId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(threadId)) {
      return res.status(400).json({ error: "Invalid threadId" });
    }
    await AgentChatThread.deleteOne({ _id: threadId, userId: req.user.userId });
    res.json({ success: true });
  } catch (error) {
    console.error("[Agent] deleteThread error:", error.message);
    res.status(500).json({ error: "Failed to delete chat thread" });
  }
};

export const streamAgentChat = async (req, res) => {
  const userMessage = String(req.body?.message || "").trim();
  const threadId = req.body?.threadId || null;
  const projectId = req.body?.projectId || null;

  if (!userMessage) {
    return res.status(400).json({ error: "Message is required" });
  }
  if (userMessage.length > 8000) {
    return res.status(400).json({ error: "Message exceeds 8000 characters" });
  }
  if (projectId && !mongoose.Types.ObjectId.isValid(projectId)) {
    return res.status(400).json({ error: "Invalid projectId" });
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const sendEvent = (event, payload) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    await runAgentChatTurn({
      userId: req.user.userId,
      threadId,
      projectId,
      userMessage,
      onEvent: sendEvent,
    });
  } catch (err) {
    console.error("[Agent] streamChat error:", err.message);
    sendEvent("error", { error: err.message || "Agent chat failed" });
  } finally {
    if (!res.writableEnded) res.end();
  }
};
