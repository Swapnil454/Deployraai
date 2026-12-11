import express from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { analyzeMonitorCheck, createMonitorFixPr } from '../controllers/monitoringFix.controller.js';
import {
  createMonitors,
  getMonitorsOverview,
  getProjectMonitors,
  getMonitor,
  checkMonitorNow,
  pauseMonitor,
  resumeMonitor,
  stopMonitor,
  pauseProjectMonitoring,
  resumeProjectMonitoring,
  stopProjectMonitoring,
  checkProjectMonitorsNow,
  startAllUserMonitors,
  getProjectMonitorSummary,
  getMonitorHistory
} from '../controllers/monitoring.controller.js';

const router = express.Router();

router.use(requireAuth);

router.get('/monitors/overview', getMonitorsOverview);
router.post('/monitors/start-all', startAllUserMonitors);

router.post('/projects/:projectId/monitors/create-default', createMonitors);
router.post('/projects/:projectId/monitors/start', createMonitors);
router.post('/projects/:projectId/monitors/check-now', checkProjectMonitorsNow);
router.patch('/projects/:projectId/monitors/pause', pauseProjectMonitoring);
router.patch('/projects/:projectId/monitors/resume', resumeProjectMonitoring);
router.patch('/projects/:projectId/monitors/stop', stopProjectMonitoring);

router.get('/projects/:projectId/monitors', getProjectMonitors);
router.get('/projects/:projectId/monitor-summary', getProjectMonitorSummary);
router.get('/projects/:projectId/monitor-checks/history', getMonitorHistory);

router.get('/monitors/:monitorId', getMonitor);
router.post('/monitors/:monitorId/check-now', checkMonitorNow);
router.patch('/monitors/:monitorId/pause', pauseMonitor);
router.patch('/monitors/:monitorId/resume', resumeMonitor);
router.patch('/monitors/:monitorId/stop', stopMonitor);

// AI Auto-Fix routes for runtime errors
router.post('/projects/:projectId/monitor-checks/:checkId/analyze', analyzeMonitorCheck);
router.post('/projects/:projectId/monitor-checks/:checkId/create-pr', createMonitorFixPr);

export default router;
