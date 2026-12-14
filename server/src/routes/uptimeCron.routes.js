import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  externalApiLimiter,
  heartbeatPingLimiter,
  otpSendLimiter,
  publicReadLimiter,
} from "../middleware/rateLimit.middleware.js";
import {
  createGroup, deleteGroup, createMonitor, deleteMonitor, bulkDeleteMonitors,
  getIncident, getMonitorDashboard,
  listChecks, listGroups, listIncidents, listMonitors,
  pauseMonitor, updateMonitor,
  ingestHeartbeatPing,
  getMonitorLatency, getMonitorUptime,
  getSystemStatus, toggleAutoNativeProber
} from "../uptime-cron/controller.js";

import {
  checkStatusPageSlug, getStatusPages, getStatusPage, createStatusPage, updateStatusPage, decideStatusPagePublish, deleteStatusPage, getPublicStatusPage
} from "../uptime-cron/statusPageController.js";

import {
  listMaintenanceWindows, getMaintenanceWindow, createMaintenanceWindow, updateMaintenanceWindow, deleteMaintenanceWindow, toggleMaintenanceWindow
} from "../uptime-cron/maintenanceController.js";

import {
  listTeamMembers, inviteTeamMember, updateTeamMember, resendTeamInvite, removeTeamMember, getInviteDetails, acceptTeamInvite,
  listTeamWorkspaces, respondToWorkspaceInvite
} from "../uptime-cron/teamController.js";

import {
  listIntegrations, createIntegration, updateIntegration, testIntegration, deleteIntegration,
  createUptimeApiKey, deleteUptimeApiKey,
  externalGetMonitors, externalGetMonitorDetail, externalGetIncidents,
  externalCreateMonitor, externalPauseMonitor, externalDeleteMonitor,
  externalMcpInfo, externalMcpHandler
} from "../uptime-cron/integrationController.js";

const router = express.Router();

// Public endpoints
router.get("/ping/:token", heartbeatPingLimiter, ingestHeartbeatPing);
router.post("/ping/:token", heartbeatPingLimiter, ingestHeartbeatPing);
router.get("/status/:slug", publicReadLimiter, getPublicStatusPage);
router.get("/invites/:token", publicReadLimiter, getInviteDetails);
router.get("/system-status", publicReadLimiter, getSystemStatus);
router.get("/external/monitors", externalApiLimiter, externalGetMonitors);
router.get("/external/monitors/:monitorId", externalApiLimiter, externalGetMonitorDetail);
router.post("/external/monitors", externalApiLimiter, externalCreateMonitor);
router.patch("/external/monitors/:monitorId/pause", externalApiLimiter, externalPauseMonitor);
router.delete("/external/monitors/:monitorId", externalApiLimiter, externalDeleteMonitor);
router.get("/external/incidents", externalApiLimiter, externalGetIncidents);
router.get("/external/mcp", externalApiLimiter, externalMcpInfo);
router.post("/external/mcp", externalApiLimiter, externalMcpHandler);

// Protected endpoints
router.use(requireAuth);

router.post("/system-status/auto-native", toggleAutoNativeProber);

// Groups
router.get("/groups",           listGroups);
router.post("/groups",          createGroup);
router.delete("/groups/:groupId", deleteGroup);

// Monitors
router.get("/monitors",                       listMonitors);
router.post("/monitors",                      createMonitor);
router.post("/monitors/bulk-delete",          bulkDeleteMonitors);
router.delete("/monitors",                    bulkDeleteMonitors);
router.get("/monitors/:monitorId",            getMonitorDashboard);
router.get("/monitors/:monitorId/checks",     listChecks);
router.get("/monitors/:monitorId/latency",    getMonitorLatency);
router.get("/monitors/:monitorId/uptime",     getMonitorUptime);
router.patch("/monitors/:monitorId",          updateMonitor);
router.patch("/monitors/:monitorId/pause",    pauseMonitor);
router.delete("/monitors/:monitorId",         deleteMonitor);

// Incidents
router.get("/incidents",               listIncidents);
router.get("/incidents/:incidentId",   getIncident);

// Protected Status Pages
router.get("/status-pages", getStatusPages);
router.get("/status-pages/check-slug", checkStatusPageSlug);
router.post("/status-pages", createStatusPage);
router.get("/status-pages/:id", getStatusPage);
router.put("/status-pages/:id", updateStatusPage);
router.post("/status-pages/:id/publish-decision", decideStatusPagePublish);
router.delete("/status-pages/:id", deleteStatusPage);

// Protected Maintenance Windows
router.get("/maintenance", listMaintenanceWindows);
router.post("/maintenance", createMaintenanceWindow);
router.get("/maintenance/:id", getMaintenanceWindow);
router.put("/maintenance/:id", updateMaintenanceWindow);
router.delete("/maintenance/:id", deleteMaintenanceWindow);
router.patch("/maintenance/:id/toggle", toggleMaintenanceWindow);

// Protected Workspaces & Notification Center Invites
router.get("/workspaces", listTeamWorkspaces);
router.post("/workspaces/invites/:memberId/respond", respondToWorkspaceInvite);

// Protected Team Members & Alert Routing
router.get("/team-members", listTeamMembers);
router.post("/team-members/invite", otpSendLimiter, inviteTeamMember);
router.patch("/team-members/:memberId", updateTeamMember);
router.post("/team-members/:memberId/resend", otpSendLimiter, resendTeamInvite);
router.delete("/team-members/:memberId", removeTeamMember);
router.post("/invites/:token/accept", acceptTeamInvite);

// Protected Integrations & API Keys
router.get("/integrations", listIntegrations);
router.post("/integrations", createIntegration);
router.patch("/integrations/:integrationId", updateIntegration);
router.post("/integrations/:integrationId/test", testIntegration);
router.delete("/integrations/:integrationId", deleteIntegration);
router.post("/api-keys", createUptimeApiKey);
router.delete("/api-keys/:keyId", deleteUptimeApiKey);

export default router;
