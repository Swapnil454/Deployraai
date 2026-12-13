import mongoose from "mongoose";
import SandboxInstance from "../models/SandboxInstance.js";
import SandboxSnapshot from "../models/SandboxSnapshot.js";
import Project from "../models/Project.js";
import {
  SANDBOX_LIMITS,
  SANDBOX_TEMPLATES,
  isModalConfigured,
  getModalOverviewStats,
  createIsolatedSandbox,
  execInSandbox,
  listSandboxFiles,
  readSandboxFile,
  writeSandboxFile,
  refreshSandboxTunnels,
  createSandboxSnapshot,
  deleteSandboxSnapshot,
  terminateIsolatedSandbox,
  syncActiveSandboxesStatus,
  execCodeSnippet,
  getSandboxGitDiff,
} from "../services/sandboxRuntime.service.js";
import { runSandboxAgentTask } from "../services/sandboxAgent.service.js";

export const getSandboxesMeta = async (req, res) => {
  try {
    const userId = req.user.userId;
    const [activeCount, totalCount, snapshotCount, projects, modalOverview] = await Promise.all([
      SandboxInstance.countDocuments({ userId, status: { $in: ["creating", "running"] } }),
      SandboxInstance.countDocuments({ userId }),
      SandboxSnapshot.countDocuments({ userId, status: "ready" }),
      Project.find({ userId })
        .select("_id repoName repoOwner repoFullName selectedBranch defaultBranch")
        .sort({ updatedAt: -1 })
        .lean(),
      getModalOverviewStats(),
    ]);

    res.json({
      configured: isModalConfigured(),
      provider: "modal",
      modalOverview,
      limits: {
        maxActivePerUser: SANDBOX_LIMITS.MAX_ACTIVE_PER_USER,
        maxSnapshotsPerUser: SANDBOX_LIMITS.MAX_SNAPSHOTS_PER_USER,
        maxCpu: SANDBOX_LIMITS.MAX_CPU,
        maxMemoryMiB: SANDBOX_LIMITS.MAX_MEMORY_MIB,
        maxTimeoutMinutes: Math.round(SANDBOX_LIMITS.MAX_TIMEOUT_MS / 60_000),
        defaultIdleMinutes: Math.round(SANDBOX_LIMITS.DEFAULT_IDLE_TIMEOUT_MS / 60_000),
      },
      counts: {
        active: activeCount,
        total: totalCount,
        snapshots: snapshotCount,
      },
      templates: Object.values(SANDBOX_TEMPLATES),
      projects,
    });
  } catch (error) {
    console.error("[Sandboxes] getMeta error:", error.message);
    res.status(500).json({ error: "Failed to load sandbox metadata" });
  }
};

export const listSandboxes = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { projectId, status } = req.query;
    const query = { userId };

    if (projectId) {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({ error: "Invalid projectId" });
      }
      query.projectId = projectId;
    }
    if (status && ["creating", "running", "terminated", "failed"].includes(status)) {
      query.status = status;
    }

    const sandboxes = await SandboxInstance.find(query)
      .populate("projectId", "repoName repoFullName selectedBranch")
      .populate("sourceSnapshotId", "name modalImageId")
      .sort({ createdAt: -1 })
      .limit(40);

    await syncActiveSandboxesStatus(sandboxes);

    res.json({
      sandboxes: sandboxes.map((s) => s.toObject()),
    });
  } catch (error) {
    console.error("[Sandboxes] list error:", error.message);
    res.status(500).json({ error: "Failed to list sandboxes" });
  }
};

export const createSandboxHandler = async (req, res) => {
  try {
    const userId = req.user.userId;
    const payload = req.body || {};

    if (payload.projectId && !mongoose.Types.ObjectId.isValid(payload.projectId)) {
      return res.status(400).json({ error: "Invalid projectId" });
    }
    if (payload.snapshotId && !mongoose.Types.ObjectId.isValid(payload.snapshotId)) {
      return res.status(400).json({ error: "Invalid snapshotId" });
    }

    const sandbox = await createIsolatedSandbox(userId, {
      name: payload.name,
      workloadType: payload.workloadType,
      agentTool: payload.agentTool,
      template: payload.template,
      snapshotId: payload.snapshotId,
      projectId: payload.projectId,
      branch: payload.branch,
      runtime: payload.runtime,
      cpu: payload.cpu,
      memoryMiB: payload.memoryMiB,
      timeoutMinutes: payload.timeoutMinutes,
      ports: payload.ports,
      blockNetwork: payload.blockNetwork,
      injectProjectEnv: payload.injectProjectEnv,
      env: payload.env,
      initialCommand: payload.initialCommand,
    });

    const populated = await SandboxInstance.findById(sandbox._id)
      .populate("projectId", "repoName repoFullName selectedBranch")
      .populate("sourceSnapshotId", "name modalImageId")
      .lean();

    res.status(201).json({ sandbox: populated || sandbox.toObject() });
  } catch (error) {
    console.error("[Sandboxes] create error:", error.message);
    res.status(400).json({ error: error.message || "Failed to create sandbox" });
  }
};

export const getSandboxDetail = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid sandbox ID" });
    }

    const doc = await SandboxInstance.findOne({ _id: id, userId: req.user.userId })
      .populate("projectId", "repoName repoFullName selectedBranch")
      .populate("sourceSnapshotId", "name modalImageId");
    if (!doc) return res.status(404).json({ error: "Sandbox not found" });

    if (doc.status === "running" || doc.status === "creating") {
      await syncActiveSandboxesStatus([doc]);
    }

    res.json({ sandbox: doc.toObject() });
  } catch (error) {
    console.error("[Sandboxes] detail error:", error.message);
    res.status(500).json({ error: "Failed to fetch sandbox details" });
  }
};

export const execSandboxCommand = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid sandbox ID" });
    }

    const doc = await SandboxInstance.findOne({ _id: id, userId: req.user.userId });
    if (!doc) return res.status(404).json({ error: "Sandbox not found" });

    const { command, cwd, timeoutMs, pty } = req.body || {};
    const io = req.app.get("io");

    const result = await execInSandbox(doc, command, {
      cwd,
      timeoutMs,
      pty,
      io,
    });

    res.json({ result, sandbox: doc.toObject() });
  } catch (error) {
    console.error("[Sandboxes] exec error:", error.message);
    res.status(400).json({ error: error.message || "Command execution failed" });
  }
};

export const listFilesHandler = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid sandbox ID" });
    }

    const doc = await SandboxInstance.findOne({ _id: id, userId: req.user.userId });
    if (!doc) return res.status(404).json({ error: "Sandbox not found" });

    const listing = await listSandboxFiles(doc, req.query.path);
    res.json(listing);
  } catch (error) {
    console.error("[Sandboxes] listFiles error:", error.message);
    res.status(400).json({ error: error.message || "Failed to list sandbox directory" });
  }
};

export const readFileHandler = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid sandbox ID" });
    }
    if (!req.query.path) {
      return res.status(400).json({ error: "path query parameter is required" });
    }

    const doc = await SandboxInstance.findOne({ _id: id, userId: req.user.userId });
    if (!doc) return res.status(404).json({ error: "Sandbox not found" });

    const file = await readSandboxFile(doc, req.query.path);
    res.json(file);
  } catch (error) {
    console.error("[Sandboxes] readFile error:", error.message);
    res.status(400).json({ error: error.message || "Failed to read sandbox file" });
  }
};

export const writeFileHandler = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid sandbox ID" });
    }
    const { path: filePath, content } = req.body || {};
    if (!filePath) {
      return res.status(400).json({ error: "path is required" });
    }

    const doc = await SandboxInstance.findOne({ _id: id, userId: req.user.userId });
    if (!doc) return res.status(404).json({ error: "Sandbox not found" });

    const saved = await writeSandboxFile(doc, filePath, content);
    res.json(saved);
  } catch (error) {
    console.error("[Sandboxes] writeFile error:", error.message);
    res.status(400).json({ error: error.message || "Failed to write sandbox file" });
  }
};

export const refreshTunnelsHandler = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid sandbox ID" });
    }

    const doc = await SandboxInstance.findOne({ _id: id, userId: req.user.userId });
    if (!doc) return res.status(404).json({ error: "Sandbox not found" });

    const tunnels = await refreshSandboxTunnels(doc);
    res.json({ tunnels });
  } catch (error) {
    console.error("[Sandboxes] refreshTunnels error:", error.message);
    res.status(400).json({ error: error.message || "Failed to refresh port tunnels" });
  }
};

export const createSnapshotHandler = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid sandbox ID" });
    }

    const doc = await SandboxInstance.findOne({ _id: id, userId: req.user.userId });
    if (!doc) return res.status(404).json({ error: "Sandbox not found" });

    const { name, description } = req.body || {};
    const snapshot = await createSandboxSnapshot(req.user.userId, doc, { name, description });
    res.status(201).json({ snapshot: snapshot.toObject() });
  } catch (error) {
    console.error("[Sandboxes] createSnapshot error:", error.message);
    res.status(400).json({ error: error.message || "Failed to snapshot sandbox" });
  }
};

export const terminateSandboxHandler = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid sandbox ID" });
    }

    const doc = await SandboxInstance.findOne({ _id: id, userId: req.user.userId });
    if (!doc) return res.status(404).json({ error: "Sandbox not found" });

    const updated = await terminateIsolatedSandbox(doc, "Terminated by user");
    res.json({ sandbox: updated.toObject() });
  } catch (error) {
    console.error("[Sandboxes] terminate error:", error.message);
    res.status(500).json({ error: "Failed to terminate sandbox" });
  }
};

export const runSandboxAgentHandler = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid sandbox ID" });
    }

    const doc = await SandboxInstance.findOne({ _id: id, userId: req.user.userId });
    if (!doc) return res.status(404).json({ error: "Sandbox not found" });

    const { prompt, agentMode } = req.body || {};
    const io = req.app.get("io");
    const output = await runSandboxAgentTask(doc, req.user.userId, {
      prompt,
      agentMode,
      io,
    });
    res.json(output);
  } catch (error) {
    console.error("[Sandboxes] runAgent error:", error.message);
    res.status(400).json({ error: error.message || "Agent execution failed" });
  }
};

export const runCodeSnippetHandler = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid sandbox ID" });
    }

    const doc = await SandboxInstance.findOne({ _id: id, userId: req.user.userId });
    if (!doc) return res.status(404).json({ error: "Sandbox not found" });

    const { language, code } = req.body || {};
    const io = req.app.get("io");
    const result = await execCodeSnippet(doc, { language, code, io });
    res.json({ result, sandbox: doc.toObject() });
  } catch (error) {
    console.error("[Sandboxes] runCode error:", error.message);
    res.status(400).json({ error: error.message || "Code snippet execution failed" });
  }
};

export const getGitDiffHandler = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid sandbox ID" });
    }

    const doc = await SandboxInstance.findOne({ _id: id, userId: req.user.userId });
    if (!doc) return res.status(404).json({ error: "Sandbox not found" });

    const diff = await getSandboxGitDiff(doc);
    res.json(diff);
  } catch (error) {
    console.error("[Sandboxes] gitDiff error:", error.message);
    res.status(400).json({ error: error.message || "Failed to inspect git diff" });
  }
};

export const listSnapshotsHandler = async (req, res) => {
  try {
    const query = { userId: req.user.userId, status: "ready" };
    if (req.query.projectId) {
      if (!mongoose.Types.ObjectId.isValid(req.query.projectId)) {
        return res.status(400).json({ error: "Invalid projectId" });
      }
      query.projectId = req.query.projectId;
    }

    const snapshots = await SandboxSnapshot.find(query)
      .populate("projectId", "repoName repoFullName")
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();

    res.json({ snapshots });
  } catch (error) {
    console.error("[Sandboxes] listSnapshots error:", error.message);
    res.status(500).json({ error: "Failed to load snapshots" });
  }
};

export const deleteSnapshotHandler = async (req, res) => {
  try {
    const { snapshotId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(snapshotId)) {
      return res.status(400).json({ error: "Invalid snapshotId" });
    }

    const snapshotDoc = await SandboxSnapshot.findOne({
      _id: snapshotId,
      userId: req.user.userId,
    });
    if (!snapshotDoc) return res.status(404).json({ error: "Snapshot not found" });

    await deleteSandboxSnapshot(snapshotDoc);
    res.json({ success: true });
  } catch (error) {
    console.error("[Sandboxes] deleteSnapshot error:", error.message);
    res.status(500).json({ error: "Failed to delete snapshot" });
  }
};
