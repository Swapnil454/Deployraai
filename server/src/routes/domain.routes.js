import express from "express";
import { addCustomDomain, getProjectDomains, getAllDomains, getDomain, verifyDomain, deleteDomain, applyCloudflareDns, updateDomain, makePrimary, redirectToPrimary, disableRedirect, checkDomainHealth, getDomainActivity } from "../controllers/domain.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { deployTriggerLimiter, sensitiveIntegrationLimiter } from "../middleware/rateLimit.middleware.js";

const router = express.Router();

router.use(requireAuth);

router.get("/domains", getAllDomains);
router.post("/projects/:projectId/domains", sensitiveIntegrationLimiter, addCustomDomain);
router.get("/projects/:projectId/domains", getProjectDomains);
router.get("/domains/:domainSetupId", getDomain);
router.post("/domains/:domainSetupId/verify", deployTriggerLimiter, verifyDomain);
router.put("/domains/:domainSetupId", updateDomain);
router.delete("/domains/:domainSetupId", sensitiveIntegrationLimiter, deleteDomain);
router.post("/domains/:domainSetupId/make-primary", deployTriggerLimiter, makePrimary);
router.post("/domains/:domainSetupId/redirect-to-primary", deployTriggerLimiter, redirectToPrimary);
router.post("/domains/:domainSetupId/disable-redirect", deployTriggerLimiter, disableRedirect);
router.post("/domains/:domainSetupId/health-check", deployTriggerLimiter, checkDomainHealth);
router.post("/domains/:domainSetupId/apply-cloudflare-dns", sensitiveIntegrationLimiter, applyCloudflareDns);
router.get("/domains/:domainSetupId/activity", getDomainActivity);

export default router;
