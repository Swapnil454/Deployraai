import express from "express";
import rateLimit from "express-rate-limit";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  getSandboxesMeta,
  listSandboxes,
  createSandboxHandler,
  getSandboxDetail,
  execSandboxCommand,
  listFilesHandler,
  readFileHandler,
  writeFileHandler,
  refreshTunnelsHandler,
  createSnapshotHandler,
  terminateSandboxHandler,
  listSnapshotsHandler,
  deleteSnapshotHandler,
  runSandboxAgentHandler,
  runCodeSnippetHandler,
  getGitDiffHandler,
} from "../controllers/sandbox.controller.js";

const router = express.Router();

const createLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Sandbox creation rate limit reached. Please wait a few minutes." },
});

const execLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many sandbox commands per minute." },
});

const agentLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many agent runs. Please wait a moment." },
});

router.use(requireAuth);

// Static routes MUST be registered before dynamic /:id routes
router.get("/meta", getSandboxesMeta);
router.get("/snapshots/list", listSnapshotsHandler);
router.delete("/snapshots/:snapshotId", deleteSnapshotHandler);

router.get("/", listSandboxes);
router.post("/", createLimiter, createSandboxHandler);

router.get("/:id", getSandboxDetail);
router.post("/:id/exec", execLimiter, execSandboxCommand);
router.post("/:id/run-code", execLimiter, runCodeSnippetHandler);
router.post("/:id/agent-run", agentLimiter, runSandboxAgentHandler);
router.get("/:id/git-diff", getGitDiffHandler);
router.get("/:id/files", listFilesHandler);
router.get("/:id/file", readFileHandler);
router.put("/:id/file", writeFileHandler);
router.post("/:id/ports", refreshTunnelsHandler);
router.post("/:id/snapshot", createLimiter, createSnapshotHandler);
router.delete("/:id", terminateSandboxHandler);

export default router;
