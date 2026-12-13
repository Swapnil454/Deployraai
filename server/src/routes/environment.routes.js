import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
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
router.post("/:projectId/reveal", revealEnvironmentVariable);
router.post("/:projectId/export", exportProjectEnvFile);
router.post("/:projectId", createOrImportEnvironmentVariables);
router.patch("/:projectId", updateEnvironmentVariable);
router.delete("/:projectId", deleteEnvironmentVariable);
router.post("/:projectId/sync", syncEnvironmentVariablesToProvider);
router.post("/:projectId/redeploy", redeployWithEnvironmentVariables);

export default router;
