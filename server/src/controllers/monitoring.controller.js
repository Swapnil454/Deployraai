import Monitor from '../models/Monitor.js';
import MonitorCheck from '../models/MonitorCheck.js';
import Project from '../models/Project.js';
import {
  createDefaultMonitors,
  ensureMonitorsForAllDeployedProjects,
  removeMonitorFromUptimeCron,
  resolveProjectDeployUrls,
  runMonitorCheck,
  runProjectMonitors,
  syncMonitorToUptimeCron
} from '../services/monitoring.service.js';

const MONITOR_TIME_RANGES = {
  '1h': { hours: 1, label: 'Last 1 Hour' },
  '6h': { hours: 6, label: 'Last 6 Hours' },
  '12h': { hours: 12, label: 'Last 12 Hours' },
  '24h': { hours: 24, label: 'Last 24 Hours' },
  '7d': { hours: 7 * 24, label: 'Last 7 Days' },
  '15d': { hours: 15 * 24, label: 'Last 15 Days' },
  '30d': { hours: 30 * 24, label: 'Last 30 Days' }
};

const getMonitorRange = (timeRange) => {
  const range = MONITOR_TIME_RANGES[timeRange] || MONITOR_TIME_RANGES['24h'];
  const endDate = new Date();
  const startDate = new Date(endDate);
  startDate.setHours(startDate.getHours() - range.hours);
  return { ...range, startDate, endDate };
};

const toServiceSummary = (stats = {}) => {
  const totalChecks = stats.totalChecks || 0;
  const onlineChecks = stats.onlineChecks || 0;
  const degradedChecks = stats.degradedChecks || 0;
  const offlineChecks = stats.offlineChecks || 0;
  const availableChecks = onlineChecks + degradedChecks;

  return {
    totalChecks,
    onlineChecks,
    degradedChecks,
    offlineChecks,
    // Availability treats degraded responses as available. Healthy is strictly 2xx/3xx and fast.
    uptimePercentage: totalChecks ? (availableChecks / totalChecks) * 100 : 0,
    healthyPercentage: totalChecks ? (onlineChecks / totalChecks) * 100 : 0,
    averageResponseTimeMs: stats.averageResponseTimeMs ? Math.round(stats.averageResponseTimeMs) : null,
    lastCheckedAt: stats.lastCheckedAt || null
  };
};

export const createMonitors = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const result = await createDefaultMonitors(projectId, null, null, {
      awaitInitialCheck: true,
      forceEnable: true,
      syncToUptime: true,
    });
    // Also ensure any already-existing enabled monitor for this project gets a fresh check & uptime_monitors sync
    if ((result.probed || 0) === 0) {
      await runProjectMonitors(projectId, { force: true, syncUptime: true });
    }
    const monitors = await Monitor.find({ projectId }).sort({ type: -1 }).lean();
    res.json({ success: true, result, monitors });
  } catch (error) {
    console.error("Create monitors error:", error);
    res.status(500).json({ error: "Failed to create monitors" });
  }
};

export const getMonitorsOverview = async (req, res) => {
  try {
    // Do not auto-start unstarted previous projects on overview load;
    // new deployments start automatically, and previous ones start when user clicks Check Now / Start Monitoring.
    const [projects, monitors] = await Promise.all([
      Project.find({ userId: req.user.userId }).select('repoName repoFullName configuration status').sort({ updatedAt: -1 }).lean(),
      Monitor.find({ userId: req.user.userId }).sort({ type: -1 }).lean(),
    ]);

    const monitorsByProject = new Map();
    for (const m of monitors) {
      const pid = m.projectId.toString();
      if (!monitorsByProject.has(pid)) monitorsByProject.set(pid, []);
      monitorsByProject.get(pid).push(m);
    }

    const deployedUrlsList = await Promise.all(
      projects.map((p) =>
        resolveProjectDeployUrls(p._id).catch(() => ({ frontendUrl: null, backendUrl: null }))
      )
    );

    const overview = projects.map((p, idx) => ({
      ...p,
      deployedUrls: deployedUrlsList[idx] || { frontendUrl: null, backendUrl: null },
      monitors: monitorsByProject.get(p._id.toString()) || [],
    }));

    res.json({ success: true, projects: overview });
  } catch (error) {
    console.error("Get monitors overview error:", error);
    res.status(500).json({ error: "Failed to load monitoring overview" });
  }
};

export const startAllUserMonitors = async (req, res) => {
  try {
    const result = await ensureMonitorsForAllDeployedProjects({ userId: req.user.userId, runUnchecked: true, forceEnable: true });
    res.json({ success: true, result });
  } catch (error) {
    console.error("Start all monitors error:", error);
    res.status(500).json({ error: "Failed to start monitors for deployed projects" });
  }
};

export const getProjectMonitors = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const monitors = await Monitor.find({ projectId }).sort({ type: -1 }).lean();
    res.json({ success: true, monitors });
  } catch (error) {
    console.error("Get monitors error:", error);
    res.status(500).json({ error: "Failed to get monitors" });
  }
};

export const getMonitor = async (req, res) => {
  try {
    const { monitorId } = req.params;
    const monitor = await Monitor.findOne({ _id: monitorId, userId: req.user.userId });
    if (!monitor) return res.status(404).json({ error: "Monitor not found" });

    const checks = await MonitorCheck.find({ monitorId }).sort({ checkedAt: -1 }).limit(50);
    res.json({ success: true, monitor, checks });
  } catch (error) {
    console.error("Get monitor error:", error);
    res.status(500).json({ error: "Failed to get monitor" });
  }
};

export const checkMonitorNow = async (req, res) => {
  try {
    const { monitorId } = req.params;
    const monitor = await Monitor.findOne({ _id: monitorId, userId: req.user.userId });
    if (!monitor) return res.status(404).json({ error: "Monitor not found" });

    if (!monitor.isEnabled || monitor.manuallyDisabled || ['paused', 'stopped'].includes(monitor.status)) {
      monitor.isEnabled = true;
      monitor.manuallyDisabled = false;
      if (['paused', 'stopped'].includes(monitor.status)) monitor.status = 'unknown';
      await monitor.save();
    }
    const updatedMonitor = await runMonitorCheck(monitorId, { force: true, syncUptime: true });
    res.json({ success: true, monitor: updatedMonitor });
  } catch (error) {
    console.error("Check monitor error:", error);
    res.status(500).json({ error: "Failed to check monitor" });
  }
};

export const pauseMonitor = async (req, res) => {
  try {
    const { monitorId } = req.params;
    const monitor = await Monitor.findOneAndUpdate(
      { _id: monitorId, userId: req.user.userId },
      { isEnabled: false, manuallyDisabled: true, status: 'paused' },
      { returnDocument: 'after' }
    );
    if (!monitor) return res.status(404).json({ error: "Monitor not found" });
    await syncMonitorToUptimeCron(monitor).catch(() => {});
    res.json({ success: true, monitor });
  } catch (error) {
    console.error("Pause monitor error:", error);
    res.status(500).json({ error: "Failed to pause monitor" });
  }
};

export const resumeMonitor = async (req, res) => {
  try {
    const { monitorId } = req.params;
    const monitor = await Monitor.findOneAndUpdate(
      { _id: monitorId, userId: req.user.userId },
      { isEnabled: true, manuallyDisabled: false, status: 'unknown' },
      { returnDocument: 'after' }
    );
    if (!monitor) return res.status(404).json({ error: "Monitor not found" });
    const checked = await runMonitorCheck(monitor._id, { force: true, syncUptime: true }).catch(() => monitor);
    res.json({ success: true, monitor: checked || monitor });
  } catch (error) {
    console.error("Resume monitor error:", error);
    res.status(500).json({ error: "Failed to resume monitor" });
  }
};

export const stopMonitor = async (req, res) => {
  try {
    const { monitorId } = req.params;
    const monitor = await Monitor.findOneAndUpdate(
      { _id: monitorId, userId: req.user.userId },
      { isEnabled: false, manuallyDisabled: true, status: 'stopped' },
      { returnDocument: 'after' }
    );
    if (!monitor) return res.status(404).json({ error: "Monitor not found" });
    await removeMonitorFromUptimeCron(monitor).catch(() => {});
    res.json({ success: true, monitor });
  } catch (error) {
    console.error("Stop monitor error:", error);
    res.status(500).json({ error: "Failed to stop monitor" });
  }
};

export const checkProjectMonitorsNow = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    // On explicit Check Now, create/enable missing monitors for deployed URLs, probe, and sync to Go Engine / Node BG checker
    await createDefaultMonitors(projectId, null, null, { awaitInitialCheck: true, forceEnable: true, syncToUptime: true });
    const results = await runProjectMonitors(projectId, { force: true, syncUptime: true });
    const monitors = await Monitor.find({ projectId }).sort({ type: -1 }).lean();
    res.json({ success: true, checkedCount: results.length, monitors });
  } catch (error) {
    console.error("Check project monitors error:", error);
    res.status(500).json({ error: "Failed to run project monitor checks" });
  }
};

export const pauseProjectMonitoring = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    await Monitor.updateMany(
      { projectId, userId: req.user.userId },
      { $set: { isEnabled: false, manuallyDisabled: true, status: 'paused' } }
    );
    const monitors = await Monitor.find({ projectId }).sort({ type: -1 });
    await Promise.all(monitors.map((m) => syncMonitorToUptimeCron(m, project.repoName || project.name).catch(() => {})));
    res.json({ success: true, monitors: monitors.map((m) => m.toObject()) });
  } catch (error) {
    console.error("Pause project monitoring error:", error);
    res.status(500).json({ error: "Failed to pause project monitoring" });
  }
};

export const resumeProjectMonitoring = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const existingCount = await Monitor.countDocuments({ projectId });
    if (existingCount === 0) {
      await createDefaultMonitors(projectId, null, null, { awaitInitialCheck: true, forceEnable: true, syncToUptime: true });
    } else {
      await Monitor.updateMany(
        { projectId, userId: req.user.userId },
        { $set: { isEnabled: true, manuallyDisabled: false, status: 'unknown' } }
      );
      await runProjectMonitors(projectId, { force: true, syncUptime: true });
    }
    const monitors = await Monitor.find({ projectId }).sort({ type: -1 }).lean();
    res.json({ success: true, monitors });
  } catch (error) {
    console.error("Resume project monitoring error:", error);
    res.status(500).json({ error: "Failed to resume project monitoring" });
  }
};

export const stopProjectMonitoring = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    await Monitor.updateMany(
      { projectId, userId: req.user.userId },
      { $set: { isEnabled: false, manuallyDisabled: true, status: 'stopped' } }
    );
    const monitors = await Monitor.find({ projectId }).sort({ type: -1 });
    await Promise.all(monitors.map((m) => removeMonitorFromUptimeCron(m).catch(() => {})));
    res.json({ success: true, monitors: monitors.map((m) => m.toObject()) });
  } catch (error) {
    console.error("Stop project monitoring error:", error);
    res.status(500).json({ error: "Failed to stop project monitoring" });
  }
};

export const getProjectMonitorSummary = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { timeRange = '24h' } = req.query;
    // Keep this bounded: this endpoint powers the monitoring table as well as
    // the overview cards, and must not return a whole retention window at once.
    const requestedPage = Number.parseInt(req.query.page, 10);
    const limit = 20;
    const page = Math.max(Number.isFinite(requestedPage) ? requestedPage : 1, 1);
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    // Read existing monitors & deployed URLs without auto-starting unstarted previous projects
    const [monitors, deployedUrls] = await Promise.all([
      Monitor.find({ projectId }).sort({ type: -1 }).lean(),
      resolveProjectDeployUrls(projectId).catch(() => ({ frontendUrl: null, backendUrl: null })),
    ]);

    const monitorIds = monitors.map(m => m._id);
    const { startDate, endDate, label } = getMonitorRange(timeRange);
    const rangeMatch = { monitorId: { $in: monitorIds }, checkedAt: { $gte: startDate, $lte: endDate } };

    const statsByMonitor = await MonitorCheck.aggregate([
      { $match: rangeMatch },
      {
        $group: {
          _id: '$monitorId',
          totalChecks: { $sum: 1 },
          onlineChecks: { $sum: { $cond: [{ $eq: ['$status', 'online'] }, 1, 0] } },
          degradedChecks: { $sum: { $cond: [{ $eq: ['$status', 'degraded'] }, 1, 0] } },
          offlineChecks: { $sum: { $cond: [{ $eq: ['$status', 'offline'] }, 1, 0] } },
          averageResponseTimeMs: { $avg: '$responseTimeMs' },
          responseTimeSamples: { $sum: { $cond: [{ $ne: ['$responseTimeMs', null] }, 1, 0] } },
          lastCheckedAt: { $max: '$checkedAt' }
        }
      }
    ]).allowDiskUse(true);

    const statsForType = (type) => {
      const typeMonitorIds = new Set(monitors.filter(m => m.type === type).map(m => m._id.toString()));
      const aggregate = statsByMonitor
        .filter(stat => typeMonitorIds.has(stat._id.toString()))
        .reduce((total, stat) => ({
          totalChecks: total.totalChecks + stat.totalChecks,
          onlineChecks: total.onlineChecks + stat.onlineChecks,
          degradedChecks: total.degradedChecks + stat.degradedChecks,
          offlineChecks: total.offlineChecks + stat.offlineChecks,
          responseTimeTotal: total.responseTimeTotal + ((stat.averageResponseTimeMs || 0) * (stat.responseTimeSamples || 0)),
          responseTimeSamples: total.responseTimeSamples + (stat.responseTimeSamples || 0),
          lastCheckedAt: !total.lastCheckedAt || stat.lastCheckedAt > total.lastCheckedAt ? stat.lastCheckedAt : total.lastCheckedAt
        }), { totalChecks: 0, onlineChecks: 0, degradedChecks: 0, offlineChecks: 0, responseTimeTotal: 0, responseTimeSamples: 0, lastCheckedAt: null });

      return toServiceSummary({
        ...aggregate,
        averageResponseTimeMs: aggregate.responseTimeSamples ? aggregate.responseTimeTotal / aggregate.responseTimeSamples : null
      });
    };

    // Derive total check count from the already-fetched aggregation
    // instead of issuing a second countDocuments full-scan.
    const totalChecks = statsByMonitor.reduce((sum, s) => sum + s.totalChecks, 0);
    const totalPages = Math.max(Math.ceil(totalChecks / limit), 1);
    const currentPage = Math.min(page, totalPages);
    const recentChecks = await MonitorCheck.find(rangeMatch)
      .select('monitorId status checkedAt responseTimeMs statusCode')
      .sort({ checkedAt: -1 })
      .skip((currentPage - 1) * limit)
      .limit(limit)
      .populate('monitorId', 'name type')
      .lean();

    const frontend = statsForType('frontend');
    const backend = statsForType('backend');
    const frontendMonitor = monitors.find(m => m.type === 'frontend') || null;
    const backendMonitor = monitors.find(m => m.type === 'backend') || null;
    const summary = {
      timeRange,
      rangeLabel: label,
      startDate,
      endDate,
      frontend,
      backend,
      monitors,
      deployedUrls: {
        frontendUrl: deployedUrls.frontendUrl || null,
        backendUrl: deployedUrls.backendUrl || null,
      },
      services: {
        hasFrontend: Boolean(frontendMonitor || deployedUrls.frontendUrl),
        hasBackend: Boolean(backendMonitor || deployedUrls.backendUrl),
        frontendMonitor,
        backendMonitor,
      },
      // Kept for compatibility with existing dashboard consumers.
      frontendUptime: frontend.uptimePercentage,
      backendUptime: backend.uptimePercentage,
      recentChecks,
      pagination: {
        page: currentPage,
        limit,
        totalChecks,
        totalPages,
        hasPreviousPage: currentPage > 1,
        hasNextPage: currentPage < totalPages
      }
    };

    res.json({ success: true, summary });
  } catch (error) {
    console.error("Get monitor summary error:", error);
    res.status(500).json({ error: "Failed to get monitor summary" });
  }
};

export const getMonitorHistory = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { timeRange = '24h' } = req.query;
    
    const project = await Project.findOne({ _id: projectId, userId: req.user.userId });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const monitors = await Monitor.find({ projectId }).lean();
    if (monitors.length === 0) return res.json({ success: true, history: { frontend: [], backend: [] } });

    const { startDate, endDate, label } = getMonitorRange(timeRange);

    const monitorIds = monitors.map(m => m._id);
    
    const checks = await MonitorCheck.find({
      monitorId: { $in: monitorIds },
      checkedAt: { $gte: startDate, $lte: endDate }
    })
    .select('monitorId status checkedAt responseTimeMs')
    .sort({ checkedAt: -1 })
    .limit(10000)
    .populate('monitorId', 'name type')
    .lean();

    // Reverse to chronological order since we fetched descending to cap memory safely
    checks.reverse();

    const history = {
      frontend: [],
      backend: []
    };

    checks.forEach(c => {
      const type = c.monitorId?.type;
      if (type === 'frontend') history.frontend.push(c);
      else if (type === 'backend') history.backend.push(c);
    });

    // Keep chart payloads small while preserving the selected range's full timeline.
    const downsample = (arr, maxItems = 45) => {
      if (arr.length <= maxItems) return arr;
      return Array.from({ length: maxItems }, (_, index) => {
        const sourceIndex = Math.round(index * (arr.length - 1) / (maxItems - 1));
        return arr[sourceIndex];
      });
    };

    history.frontend = downsample(history.frontend);
    history.backend = downsample(history.backend);

    res.json({ success: true, timeRange, rangeLabel: label, startDate, endDate, history });
  } catch (error) {
    console.error("Get monitor history error:", error);
    res.status(500).json({ error: "Failed to get monitor history" });
  }
};
