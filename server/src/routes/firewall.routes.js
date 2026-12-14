import express from "express";
import { requireAuth, verifyProjectOwnership } from "../middleware/auth.middleware.js";
import { aiActionLimiter } from "../middleware/rateLimit.middleware.js";
import {
  getFirewallOverviewConfig,
  updateFirewallSettings,
  createFirewallRule,
  toggleFirewallRule,
  deleteFirewallRule,
  addIpBlock,
  removeIpBlock,
  scanPageIntegrity,
  analyzeFirewallStack,
  verifyFirewallSetup,
  setupFirewallPr,
} from "../controllers/firewall.controller.js";

const router = express.Router();

// All management endpoints require authenticated dashboard session + project ownership
router.use(requireAuth);

router.get("/:projectId/config", verifyProjectOwnership, getFirewallOverviewConfig);
router.patch("/:projectId/settings", verifyProjectOwnership, updateFirewallSettings);

router.post("/:projectId/rules", verifyProjectOwnership, createFirewallRule);
router.patch("/:projectId/rules/:ruleId", verifyProjectOwnership, toggleFirewallRule);
router.delete("/:projectId/rules/:ruleId", verifyProjectOwnership, deleteFirewallRule);

router.post("/:projectId/ips", verifyProjectOwnership, addIpBlock);
router.delete("/:projectId/ips/:ipId", verifyProjectOwnership, removeIpBlock);

router.get("/:projectId/page-integrity", verifyProjectOwnership, aiActionLimiter, scanPageIntegrity);
router.get("/:projectId/analyze", verifyProjectOwnership, aiActionLimiter, analyzeFirewallStack);
router.get("/:projectId/verify", verifyProjectOwnership, verifyFirewallSetup);
router.post("/:projectId/setup-pr", verifyProjectOwnership, aiActionLimiter, setupFirewallPr);

export default router;
