import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { deployTriggerLimiter, secretRevealLimiter } from "../middleware/rateLimit.middleware.js";
import {
  listAllProjectsEnvironments,
  getProjectEnvironments,
  revealEnvironmentVariable,
  exportProjectEnvFile,
  createOrImportEnvironmentVariables,
  updateEnvironmentVariable,
  deleteEnvironmentVariable,
  syncEnvironmentVariablesToProvider,
  redeployWithEnvironmentVariables,
} from "../controllers/environment.controller.js";

const router = express.Router();

router.use(requireAuth);

router.get("/", listAllProjectsEnvironments);
router.get("/:projectId", getProjectEnvironments);
router.post("/:projectId/reveal", secretRevealLimiter, revealEnvironmentVariable);
router.post("/:projectId/export", secretRevealLimiter, exportProjectEnvFile);
router.post("/:projectId", createOrImportEnvironmentVariables);
router.patch("/:projectId", updateEnvironmentVariable);
router.delete("/:projectId", deleteEnvironmentVariable);
router.post("/:projectId/sync", deployTriggerLimiter, syncEnvironmentVariablesToProvider);
router.post("/:projectId/redeploy", deployTriggerLimiter, redeployWithEnvironmentVariables);

export default router;
