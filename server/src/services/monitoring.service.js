import { Resend } from 'resend';
import Monitor from '../models/Monitor.js';
import MonitorCheck from '../models/MonitorCheck.js';
import Project from '../models/Project.js';
import DomainSetup from '../models/DomainSetup.js';
import Deployment from '../models/Deployment.js';
import User from '../models/User.js';
import { uptimeDb } from '../uptime-cron/db.js';
import { buildMonitorAlertEmail } from '../utils/alertEmailTemplate.js';
import { v4 as uuidv4 } from 'uuid';
import dns from 'dns';
import net from 'net';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const ALERT_FROM_EMAIL =
  process.env.ALERT_FROM_EMAIL ||
  process.env.NOTIFICATION_FROM_EMAIL ||
  'DeployAI <onboarding@resend.dev>';

const isPrivateOrReservedIp = (rawIp) => {
  const ip = String(rawIp || '').trim();
  const normalized = ip.toLowerCase().startsWith('::ffff:') ? ip.slice(7) : ip;
  if (normalized.includes(':')) {
    const lower = normalized.toLowerCase();
    return lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80');
  }
  const parts = normalized.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  return (
    parts[0] === 0 ||
    parts[0] === 10 ||
    parts[0] === 127 ||
    parts[0] === 255 ||
    (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) ||
    (parts[0] === 169 && parts[1] === 254) ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168)
  );
};

// Security: Prevent SSRF (Server-Side Request Forgery)
// We must not allow monitors to probe internal cloud metadata, loopback, or private networks
async function validateMonitorUrl(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error(`Unsupported protocol: ${parsed.protocol}`);
    }

    const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
    if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.includes('127.0.0.') || hostname.includes('169.254.')) {
      throw new Error('Private or reserved IP ranges are not allowed');
    }

    let ips = [];
    if (net.isIP(hostname) !== 0) {
      ips = [hostname];
    } else {
      // Use OS resolver (same path as fetch()) so CNAMEs & Windows/Linux DNS resolve reliably
      try {
        const entries = await dns.promises.lookup(hostname, { all: true });
        ips = entries.map((e) => e.address).filter(Boolean);
      } catch (_) {}

      if (ips.length === 0) {
        for (const rrtype of ['A', 'AAAA']) {
          try {
            const recs = await dns.promises.resolve(hostname, rrtype);
            ips = ips.concat(recs);
          } catch (_) {}
        }
      }
    }

    if (ips.length === 0) {
      throw new Error('DNS resolution failed or returned no records');
    }

    for (const ip of ips) {
      if (isPrivateOrReservedIp(ip)) {
        throw new Error(`Resolved IP ${ip} is in a forbidden private/reserved range`);
      }
    }
    return true;
  } catch (err) {
    throw new Error(`URL Validation failed: ${err.message}`);
  }
}

const buildFullMonitorUrl = (monitor) =>
  monitor.healthPath && monitor.healthPath !== '/'
    ? (monitor.url.endsWith('/') ? monitor.url.slice(0, -1) + monitor.healthPath : monitor.url + monitor.healthPath)
    : monitor.url;

/**
 * Syncs a Project Deployment Monitor into Postgres `uptime_monitors` (UPTIMER_DB)
 * so both the Go Uptime Engine (LISTEN monitor_updates) and Node BG Checker monitor it.
 */
export const syncMonitorToUptimeCron = async (monitor, projectLabel = 'Deployment') => {
  if (!monitor) return null;
  const userIdStr = String(monitor.userId?._id || monitor.userId || '');
  if (!userIdStr) return null;

  const targetUrl = buildFullMonitorUrl(monitor);
  const paused = !monitor.isEnabled || ['paused', 'stopped'].includes(monitor.status);
  const nextStatus = paused ? 'paused' : 'pending';
  const tags = ['deployra', monitor.type, projectLabel].filter(Boolean);

  try {
    // 1. Update if already linked by uptimeMonitorId
    if (monitor.uptimeMonitorId) {
      const upd = await uptimeDb.query(
        `UPDATE uptime_monitors
         SET url = $1,
             interval_seconds = 1800,
             http_method = 'GET',
             is_paused = $2,
             status = CASE WHEN $2 THEN 'paused' WHEN status = 'paused' THEN 'pending' ELSE status END,
             managed_by = 'engine',
             tags = $3,
             updated_at = NOW()
         WHERE id = $4 AND user_id = $5
         RETURNING id`,
        [targetUrl, paused, tags, monitor.uptimeMonitorId, userIdStr]
      );
      if (upd.rowCount > 0) {
        return upd.rows[0].id;
      }
    }

    // 2. Avoid duplicates: check if same user+url (or base monitor.url) already exists in uptime_monitors
    const existing = await uptimeDb.query(
      `SELECT id FROM uptime_monitors
       WHERE user_id = $1 AND (url = $2 OR url = $3)
       ORDER BY created_at DESC LIMIT 1`,
      [userIdStr, targetUrl, monitor.url]
    );
    if (existing.rowCount > 0) {
      const existingId = existing.rows[0].id;
      await uptimeDb.query(
        `UPDATE uptime_monitors
         SET url = $1,
             interval_seconds = 1800,
             http_method = 'GET',
             is_paused = $2,
             status = CASE WHEN $2 THEN 'paused' WHEN status = 'paused' THEN 'pending' ELSE status END,
             managed_by = 'engine',
             tags = $3,
             updated_at = NOW()
         WHERE id = $4`,
        [targetUrl, paused, tags, existingId]
      );
      if (monitor.uptimeMonitorId !== existingId) {
        monitor.uptimeMonitorId = existingId;
        await monitor.save().catch(() => {});
      }
      return existingId;
    }

    // 3. Ensure default group & insert into uptime_monitors (Postgres trigger fires pg_notify 'monitor_updates')
    const groupRes = await uptimeDb.query(
      `INSERT INTO uptime_groups (user_id, name)
       VALUES ($1, 'Monitors (default)')
       ON CONFLICT (user_id, name) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [userIdStr]
    );
    const groupId = groupRes.rows[0]?.id || null;

    const ins = await uptimeDb.query(
      `INSERT INTO uptime_monitors (
         user_id, url, group_id, tags,
         interval_seconds, timeout_seconds, http_method, monitor_type,
         follow_redirects, up_status_codes, status, is_paused, managed_by
       ) VALUES (
         $1, $2, $3, $4,
         1800, 30, 'GET', 'http',
         TRUE, ARRAY['2xx', '3xx'], $5, $6, 'engine'
       ) RETURNING id`,
      [userIdStr, targetUrl, groupId, tags, nextStatus, paused]
    );
    const newId = ins.rows[0]?.id || null;
    if (newId) {
      monitor.uptimeMonitorId = newId;
      await monitor.save().catch(() => {});
    }
    return newId;
  } catch (err) {
    console.warn(`[Monitor:uptimeSync] Failed to sync ${targetUrl} to uptime_monitors:`, err?.message);
    return null;
  }
};

export const removeMonitorFromUptimeCron = async (monitor) => {
  if (!monitor?.uptimeMonitorId) return;
  const userIdStr = String(monitor.userId?._id || monitor.userId || '');
  try {
    await uptimeDb.query(
      `DELETE FROM uptime_monitors WHERE id = $1 AND user_id = $2`,
      [monitor.uptimeMonitorId, userIdStr]
    );
  } catch (err) {
    console.warn(`[Monitor:uptimeSync] Failed to remove ${monitor.uptimeMonitorId}:`, err?.message);
  }
  monitor.uptimeMonitorId = null;
  await monitor.save().catch(() => {});
};

export const resolveProjectDeployUrls = async (projectId) => {
  const domainSetup = await DomainSetup.findOne({ projectId, status: 'active' }).sort({ createdAt: -1 }).lean();
  const latestFrontendDeploy = await Deployment.findOne({ projectId, status: { $in: ['success', 'completed'] }, type: { $in: ['frontend', 'full'] } }).sort({ createdAt: -1 }).lean();
  const latestBackendDeploy = await Deployment.findOne({ projectId, status: { $in: ['success', 'completed'] }, type: { $in: ['backend', 'full'] } }).sort({ createdAt: -1 }).lean();

  let frontendUrl = null;
  let backendUrl = null;

  if (domainSetup && domainSetup.targetService !== 'backend') {
    const feDomainHost = domainSetup.frontendDomain || (domainSetup.targetService === 'frontend' ? domainSetup.rootDomain : null);
    if (feDomainHost) frontendUrl = `https://${feDomainHost}`;
  }
  if (!frontendUrl && latestFrontendDeploy) {
    frontendUrl = latestFrontendDeploy.finalSummary?.frontendUrl || latestFrontendDeploy.deploymentUrl || latestFrontendDeploy.providerUrl || latestFrontendDeploy.frontendUrl;
  }

  if (domainSetup && domainSetup.targetService !== 'frontend') {
    const beDomainHost = domainSetup.backendDomain || (domainSetup.targetService === 'backend' ? domainSetup.rootDomain : null);
    if (beDomainHost) backendUrl = `https://${beDomainHost}`;
  }
  if (!backendUrl && latestBackendDeploy) {
    backendUrl = latestBackendDeploy.finalSummary?.providerBackendUrl || latestBackendDeploy.finalSummary?.backendUrl || latestBackendDeploy.providerUrl || latestBackendDeploy.backendUrl;
  }

  if (frontendUrl && !frontendUrl.startsWith('http')) frontendUrl = `https://${frontendUrl}`;
  if (backendUrl && !backendUrl.startsWith('http')) backendUrl = `https://${backendUrl}`;
  return { frontendUrl: frontendUrl || null, backendUrl: backendUrl || null, domainSetup };
};

export const createDefaultMonitors = async (
  projectId,
  passedFrontendUrl = null,
  passedBackendUrl = null,
  options = {}
) => {
  const { awaitInitialCheck = true, forceEnable = false, syncToUptime = true } = options;
  const project = await Project.findById(projectId);
  if (!project) throw new Error("Project not found");

  const projectLabel = project.repoName || project.name || "Service";
  const resolved = await resolveProjectDeployUrls(projectId);
  let frontendUrl = passedFrontendUrl || resolved.frontendUrl;
  let backendUrl = passedBackendUrl || resolved.backendUrl;

  if (frontendUrl && !frontendUrl.startsWith('http')) frontendUrl = `https://${frontendUrl}`;
  if (backendUrl && !backendUrl.startsWith('http')) backendUrl = `https://${backendUrl}`;

  if (!frontendUrl && !backendUrl) {
    return { created: 0, frontendUrl: null, backendUrl: null, message: "No deployed URLs available to monitor" };
  }

  let createdCount = 0;
  const probeIds = [];
  const monitorsToSync = [];

  const syncMonitor = async (type, url, healthPath) => {
    let monitor = await Monitor.findOne({ projectId, type });
    let shouldProbe = false;

    if (!monitor) {
      monitor = new Monitor({
        userId: project.userId,
        projectId,
        domainSetupId: resolved.domainSetup?._id,
        name: `${projectLabel} ${type === 'frontend' ? 'Frontend' : 'Backend'}`,
        type,
        url,
        healthPath,
        isEnabled: true,
        manuallyDisabled: false,
        status: 'unknown',
      });
      await monitor.save();
      createdCount++;
      shouldProbe = true;
    } else {
      let dirty = false;
      if (monitor.url !== url) {
        monitor.url = url;
        dirty = true;
      }
      if (monitor.name?.startsWith('undefined ')) {
        monitor.name = `${projectLabel} ${type === 'frontend' ? 'Frontend' : 'Backend'}`;
        dirty = true;
      }
      const isManuallyStoppedOrPaused = monitor.manuallyDisabled || ['paused', 'stopped'].includes(monitor.status);
      if (forceEnable) {
        if (!monitor.isEnabled || monitor.manuallyDisabled || ['paused', 'stopped'].includes(monitor.status)) {
          monitor.isEnabled = true;
          monitor.manuallyDisabled = false;
          if (['paused', 'stopped'].includes(monitor.status)) {
            monitor.status = 'unknown';
          }
          dirty = true;
        }
        shouldProbe = true;
      } else if (!isManuallyStoppedOrPaused && (!monitor.lastCheckedAt || (monitor.totalChecks || 0) === 0 || dirty)) {
        if (!monitor.isEnabled) {
          monitor.isEnabled = true;
          dirty = true;
        }
        shouldProbe = true;
      }
      if (dirty) {
        await monitor.save();
      }
    }

    if (shouldProbe) {
      probeIds.push(monitor._id);
    } else if (syncToUptime && monitor.isEnabled && !monitor.uptimeMonitorId) {
      monitorsToSync.push(monitor);
    }
  };

  if (frontendUrl) {
    await syncMonitor('frontend', frontendUrl, '/');
  }

  if (backendUrl) {
    await syncMonitor('backend', backendUrl, '/health');
  }

  if (probeIds.length > 0) {
    const runProbes = Promise.all(
      probeIds.map((id) =>
        runMonitorCheck(id, { syncUptime: syncToUptime, projectLabel }).catch((err) =>
          console.warn('[Monitor] Initial probe failed:', err?.message)
        )
      )
    );
    if (awaitInitialCheck) {
      await runProbes;
    } else {
      void runProbes;
    }
  }

  if (syncToUptime && monitorsToSync.length > 0) {
    await Promise.all(monitorsToSync.map((m) => syncMonitorToUptimeCron(m, projectLabel)));
  }

  return { created: createdCount, probed: probeIds.length, frontendUrl: frontendUrl || null, backendUrl: backendUrl || null };
};

const sendAlertEmail = async (monitor, user, type = 'down') => {
  if (!resend) {
    console.warn('[Monitor:email] Skipped alert email because RESEND_API_KEY is not configured.');
    return false;
  }
  if (!user?.email) {
    console.warn(`[Monitor:email] Skipped alert email for monitor ${monitor._id}: owner user has no email.`);
    return false;
  }
  if (user.notificationPreferences?.emailEnabled === false) {
    return false;
  }

  const idempotencyKey = uuidv4();
  const fullTargetUrl = buildFullMonitorUrl(monitor);
  const frontendBase = (process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://deployraai.vercel.app').replace(/\/+$/, '');
  const monitorDashUrl = `${frontendBase}/dashboard/projects/${monitor.projectId}/monitoring`;
  const incidentDashUrl = `${frontendBase}/dashboard/projects/${monitor.projectId}/deploy`;
  const recipientName = user.name || user.githubUsername || String(user.email).split('@')[0];

  const { subject, html } = buildMonitorAlertEmail({
    eventType: type === 'up' ? 'up' : 'down',
    recipientName,
    monitorName: monitor.name || fullTargetUrl,
    checkedUrl: fullTargetUrl,
    rootCause:
      type === 'up'
        ? `HTTP ${monitor.lastStatusCode || 200} (${monitor.lastResponseTimeMs ?? '-'}ms)`
        : monitor.lastErrorMessage || (monitor.lastStatusCode ? `HTTP ${monitor.lastStatusCode}` : 'Unreachable'),
    startedAt: monitor.lastCheckedAt || new Date(),
    resolvedAt: type === 'up' ? new Date() : null,
    location: 'Deployra Scheduled Monitor',
    confirmedNote: `Confirmed across ${monitor.consecutiveFailures || 2} consecutive health checks before alerting you.`,
    monitorUrl: monitorDashUrl,
    incidentUrl: incidentDashUrl,
    maintenanceUrl: `${frontendBase}/dashboard/uptime-cron/maintenance`,
    statusPagesUrl: `${frontendBase}/dashboard/uptime-cron/status-pages`,
    dashboardUrl: `${frontendBase}/dashboard`,
  });

  try {
    const { data, error } = await resend.emails.send({
      from: ALERT_FROM_EMAIL,
      to: user.email,
      subject,
      html,
      headers: {
        'Idempotency-Key': idempotencyKey
      }
    });
    if (error) {
      console.error(`[Monitor:email] Resend rejected ${type} email to ${user.email} from ${ALERT_FROM_EMAIL}:`, error);
      return false;
    }
    console.log(`[Monitor:email] Sent ${type} email to ${user.email} (id: ${data?.id || 'ok'})`);
    return true;
  } catch (error) {
    console.error("[Monitor:email] Failed to send alert email:", error);
    return false;
  }
};

export const runMonitorCheck = async (monitorId, { force = false, syncUptime = false, projectLabel = null } = {}) => {
  // Populate userId so we can send alerts without a second DB round-trip
  const monitor = await Monitor.findById(monitorId).populate('userId', 'name githubUsername email notificationPreferences');
  if (!monitor || (!monitor.isEnabled && !force)) return null;

  const monitorUser = monitor.userId && typeof monitor.userId === 'object' && monitor.userId._id ? monitor.userId : null;
  const monitorUserId = monitorUser?._id || monitor.userId;

  let targetUrl = buildFullMonitorUrl(monitor);

  const startTime = Date.now();
  let statusCode = null;
  let status = 'offline';
  let errorMessage = null;
  let timeout = null;

  try {
    // SECURITY: Prevent SSRF
    await validateMonitorUrl(targetUrl);

    const controller = new AbortController();
    timeout = setTimeout(() => { controller.abort(); }, 30000);
    
    // Add retry for /health -> /api/health then /
    let res = await fetch(targetUrl, { 
      headers: { 'User-Agent': 'DeployAI-Monitor/1.0' },
      signal: controller.signal,
      redirect: 'follow' // follow redirects transparently; 'manual' misclassifies 301/302 as offline
    });

    if (monitor.type === 'backend' && res.status === 404 && monitor.healthPath === '/health') {
       // Retry with /api/health
       const apiHealthUrl = monitor.url.endsWith('/') ? monitor.url + 'api/health' : monitor.url + '/api/health';
       await validateMonitorUrl(apiHealthUrl); // Validate retries too
       res = await fetch(apiHealthUrl, { 
         headers: { 'User-Agent': 'DeployAI-Monitor/1.0' },
         signal: controller.signal,
         redirect: 'follow'
       });
       if (res.status !== 404) {
         monitor.healthPath = '/api/health';
         targetUrl = apiHealthUrl;
       } else {
         // Fallback to /
         await validateMonitorUrl(monitor.url); // Validate fallback
         res = await fetch(monitor.url, { 
           headers: { 'User-Agent': 'DeployAI-Monitor/1.0' },
           signal: controller.signal,
           redirect: 'follow'
         });
         if (res.status !== 404) {
           monitor.healthPath = '/';
           targetUrl = monitor.url;
         }
       }
    }

    statusCode = res.status;
    
    if (res.status >= 200 && res.status < 400) {
      status = 'online';
    } else if (res.status >= 400 && res.status < 500) {
      status = 'degraded';
    } else if (res.status >= 500) {
      status = 'offline';
    }
  } catch (err) {
    errorMessage = err.name === 'AbortError' ? 'Request timeout' : err.message;
    status = 'offline';
  } finally {
    if (timeout) clearTimeout(timeout);
  }

  const responseTimeMs = Date.now() - startTime;
  
  if (status === 'online' && responseTimeMs > 3000) {
    status = 'degraded';
  }

  const check = new MonitorCheck({
    userId: monitorUserId,
    projectId: monitor.projectId,
    monitorId: monitor._id,
    url: targetUrl,
    status,
    statusCode,
    responseTimeMs,
    errorMessage
  });
  await check.save();

  monitor.lastCheckedAt = new Date();
  monitor.lastStatusCode = statusCode;
  monitor.lastResponseTimeMs = responseTimeMs;
  monitor.lastErrorMessage = errorMessage;
  monitor.totalChecks = (monitor.totalChecks || 0) + 1;

  if (status === 'online' || status === 'degraded') {
    monitor.successfulChecks = (monitor.successfulChecks || 0) + 1;
    monitor.consecutiveFailures = 0;
    
    if (monitor.alertStatus === 'sent') {
      const sentUp = await sendAlertEmail(monitor, monitorUser, 'up');
      if (sentUp) {
        monitor.alertStatus = 'recovered';
      }
    }
  } else {
    monitor.failedChecks = (monitor.failedChecks || 0) + 1;
    monitor.consecutiveFailures = (monitor.consecutiveFailures || 0) + 1;
    
    if (monitor.consecutiveFailures >= 2) {
      const cooldownAgo = new Date(Date.now() - 25 * 60000);
      if (!monitor.lastAlertSentAt || monitor.lastAlertSentAt < cooldownAgo) {
        const sentDown = await sendAlertEmail(monitor, monitorUser, 'down');
        if (sentDown) {
          monitor.lastAlertSentAt = new Date();
          monitor.alertCount = (monitor.alertCount || 0) + 1;
          monitor.alertStatus = 'sent';
        }
      }
    }
  }

  monitor.status = status;
  monitor.uptimePercentage = monitor.totalChecks > 0 ? ((monitor.successfulChecks || 0) / monitor.totalChecks) * 100 : 100;
  
  await monitor.save();

  if (syncUptime || force) {
    let label = projectLabel;
    if (!label) {
      const p = await Project.findById(monitor.projectId).select('repoName name').lean().catch(() => null);
      label = p?.repoName || p?.name || 'Deployment';
    }
    await syncMonitorToUptimeCron(monitor, label);
  }

  return monitor;
};

export const runProjectMonitors = async (projectId, { force = false, syncUptime = false } = {}) => {
  const query = force ? { projectId } : { projectId, isEnabled: true };
  const monitors = await Monitor.find(query);
  const results = await Promise.all(
    monitors.map((m) => runMonitorCheck(m._id, { force, syncUptime }).catch((err) => {
      console.error(`[Monitor] Check failed for ${m._id}:`, err?.message);
      return null;
    }))
  );
  return results.filter(Boolean);
};

export const ensureMonitorsForAllDeployedProjects = async ({ userId = null, runUnchecked = true, forceEnable = false } = {}) => {
  const filter = userId ? { userId, status: { $in: ['success', 'completed'] } } : { status: { $in: ['success', 'completed'] } };
  const domainFilter = userId ? { userId, status: 'active' } : { status: 'active' };

  const [depProjectIds, domProjectIds] = await Promise.all([
    Deployment.distinct('projectId', filter),
    DomainSetup.distinct('projectId', domainFilter),
  ]);

  const uniqueIds = Array.from(
    new Set([...depProjectIds, ...domProjectIds].map((id) => id?.toString()).filter(Boolean))
  );

  let synced = 0;
  let created = 0;
  const BATCH_SIZE = 5;
  for (let i = 0; i < uniqueIds.length; i += BATCH_SIZE) {
    const batch = uniqueIds.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map((pid) =>
        createDefaultMonitors(pid, null, null, { awaitInitialCheck: runUnchecked, forceEnable }).catch((err) => {
          console.warn(`[Monitor:sync] Skipped project ${pid}:`, err?.message);
          return null;
        })
      )
    );
    for (const r of results) {
      if (r) {
        synced++;
        created += r.created || 0;
      }
    }
  }
  return { projectsScanned: uniqueIds.length, synced, created };
};

export const runAllMonitors = async () => {
  await Monitor.find({ isEnabled: true }).cursor().eachAsync(async (monitor) => {
    await runMonitorCheck(monitor._id).catch(console.error);
  }, { parallel: 50 });
};
