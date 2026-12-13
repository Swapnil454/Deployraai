import mongoose from "mongoose";
import Project from "../models/Project.js";
import SecurityScan from "../models/SecurityScan.js";
import SecurityVulnerability from "../models/SecurityVulnerability.js";
import { GitHubService } from "../services/providers/github.service.js";
import { resolveGithubTokenForUser, extractOwnerAndRepo } from "../services/agentReviewEngine.service.js";
import {
  startManualSecurityScan,
  createFixPrForVulnerability,
} from "../services/securityScanner.service.js";

export const listSecurityScans = async (req, res) => {
  try {
    const userId = req.user.userId;
    const {
      projectId,
      status = "all",
      severity = "all",
      hasVulnerabilities = "all",
      environment = "all",
      search = "",
    } = req.query;

    const filter = { userId };
    if (projectId) {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({ error: "Invalid projectId" });
      }
      filter.projectId = projectId;
    }
    if (status !== "all" && ["queued", "running", "completed", "failed"].includes(status)) {
      filter.status = status;
    }
    if (environment !== "all" && ["production", "preview"].includes(environment)) {
      filter.environment = environment;
    }
    if (severity !== "all" && ["critical", "high", "medium", "low"].includes(severity)) {
      filter[`severityCounts.${severity}`] = { $gt: 0 };
    }

    const [scansRaw, projects, openVulnsAgg] = await Promise.all([
      SecurityScan.find(filter)
        .populate("projectId", "repoName repoFullName selectedBranch")
        .sort({ createdAt: -1 })
        .limit(60)
        .lean(),
      Project.find({ userId })
        .select("_id repoName repoFullName selectedBranch")
        .sort({ updatedAt: -1 })
        .lean(),
      SecurityVulnerability.aggregate([
        {
          $match: {
            userId: new mongoose.Types.ObjectId(userId),
            ...(projectId ? { projectId: new mongoose.Types.ObjectId(projectId) } : {}),
            status: "open",
          },
        },
        {
          $group: {
            _id: "$severity",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const q = String(search || "").trim().toLowerCase();
    const scans = scansRaw.filter((s) => {
      const totalDetected =
        (s.severityCounts?.critical || 0) +
        (s.severityCounts?.high || 0) +
        (s.severityCounts?.medium || 0) +
        (s.severityCounts?.low || 0);

      if (hasVulnerabilities === "yes" && totalDetected === 0) return false;
      if (hasVulnerabilities === "no" && totalDetected > 0) return false;

      if (q) {
        const name = String(s.projectId?.repoName || s.repoFullName || "").toLowerCase();
        const sha = String(s.commitSha || "").toLowerCase();
        const branch = String(s.branch || "").toLowerCase();
        return name.includes(q) || sha.includes(q) || branch.includes(q);
      }
      return true;
    });

    const openBySev = { critical: 0, high: 0, medium: 0, low: 0 };
    let openTotal = 0;
    for (const row of openVulnsAgg) {
      if (openBySev[row._id] !== undefined) openBySev[row._id] = row.count;
      openTotal += row.count;
    }

    res.json({
      summary: {
        totalScans: scansRaw.length,
        runningScans: scansRaw.filter((s) => s.status === "queued" || s.status === "running").length,
        openVulnerabilities: openTotal,
        criticalOpen: openBySev.critical,
        highOpen: openBySev.high,
      },
      projects,
      scans,
    });
  } catch (error) {
    console.error("[SecurityScans] list error:", error.message);
    res.status(500).json({ error: "Failed to load security scans" });
  }
};

export const getSecurityScanDetail = async (req, res) => {
  try {
    const { scanId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(scanId)) {
      return res.status(400).json({ error: "Invalid scanId" });
    }

    const scan = await SecurityScan.findOne({ _id: scanId, userId: req.user.userId })
      .populate("projectId", "repoName repoFullName selectedBranch")
      .lean();
    if (!scan) return res.status(404).json({ error: "Security scan not found" });

    const [activeFindings, resolvedFindings] = await Promise.all([
      SecurityVulnerability.find({
        userId: req.user.userId,
        lastSeenScanId: scan._id,
      })
        .sort({ severity: 1, updatedAt: -1 })
        .lean(),
      SecurityVulnerability.find({
        userId: req.user.userId,
        resolvedInScanId: scan._id,
      })
        .sort({ updatedAt: -1 })
        .lean(),
    ]);

    res.json({
      scan,
      findings: activeFindings,
      resolvedInThisScan: resolvedFindings,
    });
  } catch (error) {
    console.error("[SecurityScans] detail error:", error.message);
    res.status(500).json({ error: "Failed to load scan details" });
  }
};

export const triggerManualSecurityScan = async (req, res) => {
  try {
    const { projectId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({ error: "Invalid projectId" });
    }

    const scan = await startManualSecurityScan({
      userId: req.user.userId,
      projectId,
      environment: req.body?.environment === "preview" ? "preview" : "production",
      branchOverride: req.body?.branch ? String(req.body.branch).trim() : null,
      publishGithubStatus: Boolean(req.body?.publishGithubStatus),
    });

    res.status(202).json({ success: true, scan });
  } catch (error) {
    console.error("[SecurityScans] trigger error:", error.message);
    res.status(500).json({ error: error.message || "Failed to start security scan" });
  }
};

export const publishScanStatusToGithub = async (req, res) => {
  try {
    const { scanId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(scanId)) {
      return res.status(400).json({ error: "Invalid scanId" });
    }

    const scan = await SecurityScan.findOne({ _id: scanId, userId: req.user.userId });
    if (!scan) return res.status(404).json({ error: "Security scan not found" });
    if (scan.status !== "completed") {
      return res.status(400).json({ error: "Scan must be completed before reporting to GitHub" });
    }

    const project = await Project.findOne({ _id: scan.projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const { owner, repo } = extractOwnerAndRepo(project);
    const token = await resolveGithubTokenForUser(req.user.userId);
    const github = new GitHubService(token);

    const crit = scan.severityCounts?.critical || 0;
    const high = scan.severityCounts?.high || 0;
    const total = crit + high + (scan.severityCounts?.medium || 0) + (scan.severityCounts?.low || 0);

    await github.createCommitStatus(owner, repo, scan.commitSha, {
      state: crit > 0 || high > 0 ? "failure" : "success",
      context: "DeployAI Security Scan",
      description:
        crit > 0 || high > 0
          ? `${crit} critical, ${high} high vulnerability finding(s)`
          : `Passed (${total} non-blocking note(s), Score ${scan.securityScore}/100)`,
    });

    scan.reportPublishedToGithub = true;
    await scan.save();

    res.json({ success: true, scan });
  } catch (error) {
    console.error("[SecurityScans] github status error:", error.message);
    res.status(500).json({ error: error.message || "Failed to publish status to GitHub" });
  }
};

export const listSecurityVulnerabilities = async (req, res) => {
  try {
    const userId = req.user.userId;
    const {
      projectId,
      status = "open",
      severity = "all",
      category = "all",
      environment = "all",
      search = "",
    } = req.query;

    const baseMatch = { userId: new mongoose.Types.ObjectId(userId) };
    if (projectId) {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({ error: "Invalid projectId" });
      }
      baseMatch.projectId = new mongoose.Types.ObjectId(projectId);
    }

    const queryFilter = { ...baseMatch };
    if (status !== "all" && ["open", "fixed", "ignored"].includes(status)) {
      queryFilter.status = status;
    }
    if (severity !== "all" && ["critical", "high", "medium", "low"].includes(severity)) {
      queryFilter.severity = severity;
    }
    if (category !== "all") {
      queryFilter.category = category;
    }
    if (environment !== "all" && ["production", "preview"].includes(environment)) {
      queryFilter.environment = environment;
    }

    const [rawList, statusAgg, severityAgg] = await Promise.all([
      SecurityVulnerability.find(queryFilter)
        .populate("projectId", "repoName repoFullName")
        .sort({ updatedAt: -1 })
        .limit(150)
        .lean(),
      SecurityVulnerability.aggregate([
        { $match: baseMatch },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      SecurityVulnerability.aggregate([
        { $match: { ...baseMatch, status: "open" } },
        { $group: { _id: "$severity", count: { $sum: 1 } } },
      ]),
    ]);

    const q = String(search || "").trim().toLowerCase();
    const vulnerabilities = rawList.filter((v) => {
      if (!q) return true;
      return (
        String(v.title || "").toLowerCase().includes(q) ||
        String(v.filePath || "").toLowerCase().includes(q) ||
        String(v.cveId || "").toLowerCase().includes(q) ||
        String(v.projectId?.repoName || "").toLowerCase().includes(q) ||
        String(v.description || "").toLowerCase().includes(q)
      );
    });

    const statusCounts = { open: 0, fixed: 0, ignored: 0 };
    for (const s of statusAgg) {
      if (statusCounts[s._id] !== undefined) statusCounts[s._id] = s.count;
    }
    const openSeverityCounts = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const sv of severityAgg) {
      if (openSeverityCounts[sv._id] !== undefined) openSeverityCounts[sv._id] = sv.count;
    }

    res.json({
      summary: { ...statusCounts, openSeverityCounts },
      vulnerabilities,
    });
  } catch (error) {
    console.error("[SecurityVulns] list error:", error.message);
    res.status(500).json({ error: "Failed to load vulnerabilities" });
  }
};

export const updateSecurityVulnerabilityStatus = async (req, res) => {
  try {
    const { vulnerabilityId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(vulnerabilityId)) {
      return res.status(400).json({ error: "Invalid vulnerabilityId" });
    }
    const nextStatus = req.body?.status;
    if (!["open", "ignored"].includes(nextStatus)) {
      return res.status(400).json({ error: "Status must be 'open' or 'ignored'" });
    }

    const vuln = await SecurityVulnerability.findOne({
      _id: vulnerabilityId,
      userId: req.user.userId,
    });
    if (!vuln) return res.status(404).json({ error: "Vulnerability not found" });

    vuln.status = nextStatus;
    vuln.ignoredReason =
      nextStatus === "ignored" ? String(req.body?.ignoredReason || "Marked ignored by user").slice(0, 300) : null;
    if (nextStatus === "open") {
      vuln.resolvedAt = null;
      vuln.resolvedInScanId = null;
    }
    await vuln.save();

    res.json({ success: true, vulnerability: vuln });
  } catch (error) {
    console.error("[SecurityVulns] update error:", error.message);
    res.status(500).json({ error: "Failed to update vulnerability status" });
  }
};

export const createSecurityFixPr = async (req, res) => {
  try {
    const { vulnerabilityId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(vulnerabilityId)) {
      return res.status(400).json({ error: "Invalid vulnerabilityId" });
    }
    const vuln = await SecurityVulnerability.findOne({
      _id: vulnerabilityId,
      userId: req.user.userId,
    }).select("projectId");
    if (!vuln) return res.status(404).json({ error: "Vulnerability not found" });

    const result = await createFixPrForVulnerability({
      projectId: vuln.projectId,
      userId: req.user.userId,
      vulnerabilityId,
    });

    res.json({ success: true, ...result });
  } catch (error) {
    console.error("[SecurityVulns] fix-pr error:", error.message);
    res.status(500).json({ error: error.message || "Failed to open Fix PR" });
  }
};
