import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  listSecurityScans,
  getSecurityScanDetail,
  triggerManualSecurityScan,
  publishScanStatusToGithub,
  listSecurityVulnerabilities,
  updateSecurityVulnerabilityStatus,
  createSecurityFixPr,
} from "../controllers/securityScan.controller.js";

const router = express.Router();

router.use(requireAuth);

router.get("/scans", listSecurityScans);
router.get("/scans/:scanId", getSecurityScanDetail);
router.post("/scans/:projectId", triggerManualSecurityScan);
router.post("/scans/:scanId/report-github", publishScanStatusToGithub);

router.get("/vulnerabilities", listSecurityVulnerabilities);
router.patch("/vulnerabilities/:vulnerabilityId", updateSecurityVulnerabilityStatus);
router.post("/vulnerabilities/:vulnerabilityId/fix-pr", createSecurityFixPr);

export default router;
