import express from "express";
import { analyzeProject, createProject, getProjects, getProject, updateProjectConfig, enableAnalytics, disableAnalytics, getAnalyticsSummary, getProjectUsage, getAiUsage, deleteProject } from "../controllers/project.controller.js";
import { autoInjectAnalytics, autoInjectObservability, autoInjectProfiling, verifyAnalytics, verifyObservability, verifyProfiling, analyzeProjectForAnalytics, analyzeProjectForObservability, analyzeProjectForProfiling } from "../controllers/analytics.controller.js";
import { getProjectDeployments } from "../controllers/deployment.controller.js";
import { getSpeedInsightsConfig, setupSpeedInsightsPr } from "../controllers/speedInsightsSetup.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { aiActionLimiter, deployTriggerLimiter } from "../middleware/rateLimit.middleware.js";

const router = express.Router();

router.use(requireAuth);

router.post("/analyze", aiActionLimiter, analyzeProject);

import { listProjectFixPrs } from "../controllers/fixPr.controller.js";

// Phase 3 Endpoints
router.post("/", deployTriggerLimiter, createProject);
router.get("/", getProjects);
router.get("/usage/ai", getAiUsage);
router.get("/:id", getProject);
router.delete("/:id", deployTriggerLimiter, deleteProject);
router.put("/:id/config", deployTriggerLimiter, updateProjectConfig);
router.get("/:projectId/deployments", getProjectDeployments);
router.get("/:projectId/fix-prs", listProjectFixPrs);
router.get("/:projectId/analytics/summary", getAnalyticsSummary);
router.get("/:id/usage", getProjectUsage);
router.post("/:projectId/analytics/enable", enableAnalytics);
router.post("/:projectId/analytics/disable", disableAnalytics);
router.post("/:projectId/analytics/analyze", aiActionLimiter, analyzeProjectForAnalytics);
router.post("/:projectId/analytics/auto-inject", aiActionLimiter, autoInjectAnalytics);
router.post("/:projectId/analytics/verify", verifyAnalytics);

router.post("/:projectId/observability/analyze", aiActionLimiter, analyzeProjectForObservability);
router.post("/:projectId/observability/auto-inject", aiActionLimiter, autoInjectObservability);
router.post("/:projectId/observability/verify", verifyObservability);
router.post("/:projectId/profiling/analyze", aiActionLimiter, analyzeProjectForProfiling);
router.post("/:projectId/profiling/auto-inject", aiActionLimiter, autoInjectProfiling);
router.post("/:projectId/profiling/verify", verifyProfiling);

router.get("/:projectId/speed-insights/config", getSpeedInsightsConfig);
router.post("/:projectId/speed-insights/setup-pr", aiActionLimiter, setupSpeedInsightsPr);

export default router;
