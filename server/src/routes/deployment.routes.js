import express from "express";
import { 
  triggerFrontendDeployment,
  triggerBackendDeployment,
  triggerFullDeployment,
  getDeployment,
  syncDeployment,
  explainDeploymentError,
  retryDeployment,
  getUserDeployments,
  deleteDeployment,
  rollbackDeployment,
  cancelDeployment
} from "../controllers/deployment.controller.js";
import { applyConfigFix } from "../controllers/configFix.controller.js";
import {
  getDeploymentResources,
  getDeploymentSourceTree,
  getDeploymentSourceFile,
  getDeploymentOpenGraph,
} from "../controllers/deploymentInspector.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { aiActionLimiter, deployTriggerLimiter } from "../middleware/rateLimit.middleware.js";

const router = express.Router();

router.use(requireAuth);

router.post("/:projectId/frontend", deployTriggerLimiter, triggerFrontendDeployment);
router.post("/:projectId/backend", deployTriggerLimiter, triggerBackendDeployment);
router.post("/:projectId/full", deployTriggerLimiter, triggerFullDeployment);

router.get("/", getUserDeployments);
router.get("/:deploymentId", getDeployment);
router.get("/:deploymentId/resources", getDeploymentResources);
router.get("/:deploymentId/source", getDeploymentSourceTree);
router.get("/:deploymentId/source/file", getDeploymentSourceFile);
router.get("/:deploymentId/open-graph", getDeploymentOpenGraph);
router.post("/:deploymentId/sync", deployTriggerLimiter, syncDeployment);
router.post("/:deploymentId/explain-error", aiActionLimiter, explainDeploymentError);
router.post("/:deploymentId/retry", deployTriggerLimiter, retryDeployment);
router.post("/:deploymentId/rollback", deployTriggerLimiter, rollbackDeployment);
router.post("/:deploymentId/cancel", deployTriggerLimiter, cancelDeployment);
router.delete("/:deploymentId", deleteDeployment);
router.post("/:deploymentId/apply-config-fix", aiActionLimiter, applyConfigFix);

// Auto-Fix PR route
import { createFixPr } from "../controllers/fixPr.controller.js";
router.post("/:deploymentId/create-fix-pr", aiActionLimiter, createFixPr);

export default router;
