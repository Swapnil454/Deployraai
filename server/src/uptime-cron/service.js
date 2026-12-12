import { uptimeDb } from "./db.js";
import { chWrite } from "../utils/clickhouse.js";
import {
  CLICKHOUSE_TELEMETRY_TABLE,
  CLICKHOUSE_HOURLY_ROLLUPS_TABLE,
  CLICKHOUSE_DAILY_ROLLUPS_TABLE,
  ensureClickHouseTelemetrySchema,
} from "./clickhouseSchema.js";
import { runHttpCheck } from "./checker.js";
import { runPingCheck } from "./pingChecker.js";
import { runPortCheck } from "./portChecker.js";
import { runDnsCheck } from "./dnsChecker.js";
import { runUdpCheck } from "./udpChecker.js";
import { refreshMaintenanceCache, isMonitorUnderMaintenance } from "./maintenanceEvaluation.js";
import { dispatchIncidentTeamAlerts, dispatchPendingIncidentAlerts } from "./teamController.js";
import { dispatchIncidentIntegrationAlerts, dispatchPendingIntegrationAlerts } from "./integrationController.js";
import crypto from "node:crypto";

const MAX_IDLE_POLL_MS = 15_000;
let scheduler = null;
let running = false;
let dynamicAutoNativeOverride = null;

// --- HYPER-OPTIMIZED BATCHING BUFFERS ---
const checksLogBuffer = [];
const dailyMetricsBuffer = new Map();
const clickhouseBuffer = [];
let isFlushingPg = false;
let isFlushingCh = false;

function bufferDailyMetric(monitorId, success, responseTimeMs) {
  const dateStr = new Date().toISOString().split('T')[0];
  const key = `${monitorId}_${dateStr}`;
  if (!dailyMetricsBuffer.has(key)) {
    dailyMetricsBuffer.set(key, { monitorId, date: dateStr, total: 0, successful: 0, responseTime: 0 });
  }
  const entry = dailyMetricsBuffer.get(key);
  entry.total++;
  if (success) entry.successful++;
  entry.responseTime += responseTimeMs;
}

async function flushPostgresBuffers() {
  if (isFlushingPg) return;
  if (checksLogBuffer.length === 0 && dailyMetricsBuffer.size === 0) return;
  
  isFlushingPg = true;
  let client;
  try {
    client = await uptimeDb.connect();
    await client.query("BEGIN");
    
    if (checksLogBuffer.length > 0) {
      const batch = checksLogBuffer.splice(0, checksLogBuffer.length);
      const values = [];
      const flatArgs = [];
      let i = 1;
      for (const log of batch) {
        values.push(`($${i++}, $${i++}, $${i++}, $${i++}, $${i++}, $${i++}, $${i++}, $${i++}, $${i++}, $${i++}, $${i++})`);
        flatArgs.push(log.id, log.monitorId, log.success, log.statusCode, log.responseTimeMs, log.errorMessage, log.location, log.isSlow, log.suppressedByWindowId, log.latencyUs || Math.round((log.responseTimeMs || 0) * 1000), log.checkedAt || new Date());
      }
      const query = `
        INSERT INTO uptime_checks_log 
        (id, monitor_id, success, status_code, response_time_ms, error_message, location, is_slow, suppressed_by_window_id, latency_us, checked_at)
        VALUES ${values.join(", ")}
      `;
      await client.query(query, flatArgs);
    }
    
    if (dailyMetricsBuffer.size > 0) {
      const batch = Array.from(dailyMetricsBuffer.values());
      dailyMetricsBuffer.clear();
      const values = [];
      const flatArgs = [];
      let i = 1;
      for (const m of batch) {
        values.push(`($${i++}, $${i++}::date, $${i++}, $${i++}, $${i++})`);
        flatArgs.push(m.monitorId, m.date, m.total, m.successful, m.responseTime);
      }
      const query = `
        INSERT INTO uptime_daily_metrics (monitor_id, date, total_checks, successful_checks, total_response_time_ms)
        VALUES ${values.join(", ")}
        ON CONFLICT (monitor_id, date) DO UPDATE SET
          total_checks = uptime_daily_metrics.total_checks + EXCLUDED.total_checks,
          successful_checks = uptime_daily_metrics.successful_checks + EXCLUDED.successful_checks,
          total_response_time_ms = uptime_daily_metrics.total_response_time_ms + EXCLUDED.total_response_time_ms
      `;
      await client.query(query, flatArgs);
    }
    
    await client.query("COMMIT");
  } catch (error) {
    if (client) {
      try { await client.query("ROLLBACK"); } catch {}
    }
    console.error("[Uptime Cron] Batch Postgres flush error:", error.message);
  } finally {
    isFlushingPg = false;
    if (client) client.release();
  }
}

async function flushClickHouseBuffer() {
  if (isFlushingCh || clickhouseBuffer.length === 0) return;
  isFlushingCh = true;
  const chBatch = clickhouseBuffer.splice(0, clickhouseBuffer.length);
  try {
    await ensureClickHouseTelemetrySchema(chWrite);
    await chWrite.insert({
      table: CLICKHOUSE_TELEMETRY_TABLE,
      values: chBatch,
      format: 'JSONEachRow'
    });
  } catch (chErr) {
    if (chErr?.code === '60' || chErr?.type === 'UNKNOWN_TABLE' || chErr?.message?.includes('Unknown table')) {
      try {
        await ensureClickHouseTelemetrySchema(chWrite, { force: true });
        await chWrite.insert({
          table: CLICKHOUSE_TELEMETRY_TABLE,
          values: chBatch,
          format: 'JSONEachRow'
        });
        return;
      } catch (retryErr) {
        console.error("[Uptime Cron] ClickHouse retry flush error:", retryErr.message);
      }
    } else {
      console.error("[Uptime Cron] ClickHouse flush error:", chErr.message);
    }
    // Put back rows into buffer up to a sensible limit (5,000) so transient hiccups don't lose data
    if (clickhouseBuffer.length < 5000) {
      clickhouseBuffer.unshift(...chBatch);
    }
  } finally {
    isFlushingCh = false;
  }
}

export async function flushBuffers() {
  await Promise.allSettled([
    flushPostgresBuffers(),
    flushClickHouseBuffer()
  ]);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function purgeMonitorBuffers(monitorIds) {
  const idSet = new Set((monitorIds || []).map((id) => String(id)));
  if (idSet.size === 0) return;

  for (let i = checksLogBuffer.length - 1; i >= 0; i--) {
    if (idSet.has(String(checksLogBuffer[i].monitorId))) {
      checksLogBuffer.splice(i, 1);
    }
  }
  for (const key of dailyMetricsBuffer.keys()) {
    const monId = key.split("_")[0];
    if (idSet.has(monId)) {
      dailyMetricsBuffer.delete(key);
    }
  }
  for (let i = clickhouseBuffer.length - 1; i >= 0; i--) {
    if (idSet.has(String(clickhouseBuffer[i].monitor_id))) {
      clickhouseBuffer.splice(i, 1);
    }
  }
}

/**
 * Permanently delete one or more monitors and clear all associated database records:
 * - PostgreSQL uptime_monitors (transactionally cascading to checks, incidents, activity,
 *   metrics, heartbeat state, status-page/maintenance links, notifications, integrations, API keys)
 * - In-memory Node prober batch buffers
 * - ClickHouse raw telemetry & hourly/daily rollup partitions (best-effort async mutation)
 */
export async function deleteMonitorsAndClearData(userId, rawIds) {
  const cleanIds = [...new Set(
    (Array.isArray(rawIds) ? rawIds : [rawIds])
      .filter((id) => typeof id === "string" && UUID_PATTERN.test(id.trim()))
      .map((id) => id.trim())
  )];
  if (cleanIds.length === 0) return [];
  if (cleanIds.length > 500) {
    throw new Error("Cannot delete more than 500 monitors in a single request.");
  }

  let deletedIds = [];
  const client = await uptimeDb.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `DELETE FROM uptime_monitors
       WHERE user_id = $1 AND id = ANY($2::uuid[])
       RETURNING id`,
      [userId, cleanIds]
    );
    deletedIds = rows.map((r) => r.id);
    await client.query("COMMIT");
  } catch (err) {
    try { await client.query("ROLLBACK"); } catch {}
    throw err;
  } finally {
    client.release();
  }

  if (deletedIds.length === 0) return [];

  purgeMonitorBuffers(deletedIds);

  // Best-effort non-blocking ClickHouse cleanup for raw telemetry + rollups
  const chTables = [
    CLICKHOUSE_TELEMETRY_TABLE,
    CLICKHOUSE_HOURLY_ROLLUPS_TABLE,
    CLICKHOUSE_DAILY_ROLLUPS_TABLE,
  ];
  void Promise.allSettled(
    chTables.map((tableName) =>
      chWrite.command({
        query: `ALTER TABLE ${tableName} DELETE WHERE monitor_id IN ({ids:Array(UUID)}) SETTINGS mutations_sync = 0`,
        query_params: { ids: deletedIds },
        abort_signal: AbortSignal.timeout(4000),
      })
    )
  );

  return deletedIds;
}

// Flush buffers every 5 seconds asynchronously
setInterval(() => void flushBuffers(), 5000);

// --- TTL PRUNING CRON ---
async function pruneOldLogs() {
  try {
    await uptimeDb.query(`DELETE FROM uptime_checks_log WHERE checked_at < NOW() - INTERVAL '12 hours'`);
  } catch (err) {
    console.error("[Uptime Cron] Pruning error:", err.message);
  }
}
// Run pruning every 1 hour to protect database size
setInterval(() => void pruneOldLogs(), 60 * 60 * 1000);

async function claimDueMonitors(fallbackMode = false) {
  const managedClause = fallbackMode ? "" : " AND managed_by != 'engine'";
  const { rows } = await uptimeDb.query(
    "WITH due AS ("
    + " SELECT id FROM uptime_monitors"
    + " WHERE is_paused = FALSE"
    + " AND monitor_type != 'heartbeat'"
    + managedClause
    + " AND (checking_at IS NULL OR checking_at < NOW() - INTERVAL '2 minutes')"
    + " AND (last_checked_at IS NULL OR last_checked_at + (interval_seconds * INTERVAL '1 second') <= NOW())"
    + " ORDER BY last_checked_at NULLS FIRST LIMIT 100 FOR UPDATE SKIP LOCKED"
    + " ) UPDATE uptime_monitors monitor"
    + " SET checking_at = NOW(),"
    + "     last_checked_at = CASE"
    + "       WHEN monitor.last_checked_at IS NULL"
    + "         OR monitor.last_checked_at < NOW() - (monitor.interval_seconds * INTERVAL '2 seconds')"
    + "       THEN NOW()"
    + "       ELSE monitor.last_checked_at + (monitor.interval_seconds * INTERVAL '1 second')"
    + "     END,"
    + "     updated_at = NOW()"
    + " FROM due WHERE monitor.id = due.id RETURNING monitor.*",
  );
  return rows;
}

/**
 * Log activity entry — best-effort, OUTSIDE main transaction.
 * If the uptime_incident_activity table doesn't exist yet we silently skip.
 */
async function logActivity(incidentId, checkLogId, eventType, message, statusCode, responseTimeMs, location) {
  try {
    await uptimeDb.query(
      `INSERT INTO uptime_incident_activity
         (incident_id, check_log_id, event_type, message, status_code, response_time_ms, location)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [incidentId, checkLogId, eventType, message, statusCode, responseTimeMs, location ?? "default"],
    );
  } catch {
    // Table may not exist yet — activity logging is non-critical
  }
}

async function persistCheck(monitor, result) {
  const client = await uptimeDb.connect();
  let checkLogId = null;
  let newIncidentId = null;
  let resolvedIncidentId = null;
  let resolvedSlowIncidentId = null;
  let newSlowIncidentId = null;
  let updatedIncidentId = null;

  try {
    await client.query("BEGIN");

    const maintenanceWindowId = isMonitorUnderMaintenance(monitor.id);
    const isSuppressed = !!maintenanceWindowId;

    // ── Slow-response flag ─────────────────────────────────────────────────────
    const isSlow = (
      result.success
      && monitor.slow_response_alert_enabled
      && monitor.slow_response_threshold_ms > 0
      && result.responseTimeMs > monitor.slow_response_threshold_ms
    );

    // ── 1. Buffer the check log and daily rollup in memory (Zero DB write latency) ───────────
    const executedAt = new Date();
    checkLogId = crypto.randomUUID();
    checksLogBuffer.push({
      id: checkLogId,
      monitorId: monitor.id,
      success: result.success,
      statusCode: result.statusCode,
      responseTimeMs: result.responseTimeMs,
      latencyUs: result.latencyUs || Math.round((result.responseTimeMs || 0) * 1000),
      errorMessage: result.errorMessage,
      location: monitor.location ?? "default",
      isSlow,
      suppressedByWindowId: maintenanceWindowId,
      checkedAt: executedAt
    });
    
    bufferDailyMetric(monitor.id, result.success || isSuppressed, result.responseTimeMs);

    // Buffer ClickHouse Telemetry natively with full schema parity (V2 Architecture)
    const nowIso = executedAt.toISOString().replace('T', ' ').replace('Z', '');
    const probeKind = 1; // 1 = Node.js Prober Fallback
    const monitorTypeNum = monitor.monitor_type === "ping" ? 2 : (monitor.monitor_type === "port" ? 3 : (monitor.monitor_type === "dns" ? 4 : (monitor.monitor_type === "udp" ? 5 : 1)));
    const respTime = Math.max(0, Math.round(result.responseTimeMs || 0));

    clickhouseBuffer.push({
      monitor_id: monitor.id,
      checked_at: nowIso,
      status_code: result.statusCode || (result.success ? 200 : 0),
      success: result.success ? 1 : 0,
      response_time_ms: respTime,
      error_message: result.errorMessage ? String(result.errorMessage).slice(0, 500) : "",
      location: monitor.location || "default",
      suppressed_by_window_id: maintenanceWindowId || null,
      latency_us: respTime * 1000,
      status: result.success ? 1 : 0,
      err_code: result.success ? 0 : (result.cause === 'timeout' ? 1 : 2),
      monitor_type: monitorTypeNum,
      probe_kind: probeKind,
      interval_s: monitor.interval_seconds || 30,
      phase_kind: 0,
      attempts: 1,
      total_latency_us: respTime * 1000,
      reused: 0,
      did_resume: 0,
      req_method: 1,
      req_scheme: (monitor.url && monitor.url.startsWith("https")) ? 1 : 0,
      generation: 1
    });

    // ── 2. Core incident management (ONE incident per downtime span) ───────────
    const nextStatus = result.success || isSuppressed ? "up" : "down"; // Status remains UP if suppressed

    if (!result.success && !isSuppressed) {
      // Look for any OPEN non-slow incident for this monitor
      const { rows: open } = await client.query(
        `SELECT id FROM uptime_incidents
         WHERE monitor_id = $1
           AND resolved_at IS NULL
           AND cause != 'slow_response'
         ORDER BY started_at DESC LIMIT 1`,
        [monitor.id],
      );

      if (open.length === 0) {
        // ── First failure: open ONE new incident ─────────────────────────────
        const { rows: inc } = await client.query(
          `INSERT INTO uptime_incidents
             (monitor_id, cause, first_error_message, affected_checks)
           VALUES ($1, $2, $3, 1)
           RETURNING id`,
          [monitor.id, result.cause, result.errorMessage],
        );
        newIncidentId = inc[0].id;
      } else {
        // ── Continued failure: increment counter, do NOT create new incident ──
        updatedIncidentId = open[0].id;
        await client.query(
          `UPDATE uptime_incidents
           SET affected_checks = COALESCE(affected_checks, 1) + 1,
               last_checked_at = NOW()
           WHERE id = $1`,
          [updatedIncidentId],
        );
      }
    }

    if ((result.success || isSuppressed) && monitor.status !== "up") {
      // ── Recovery or Maintenance start: resolve open downtime incident ───────────────────────────
      const { rows: resolved } = await client.query(
        `UPDATE uptime_incidents
         SET resolved_at = NOW()
         WHERE monitor_id = $1
           AND resolved_at IS NULL
           AND cause != 'slow_response'
         RETURNING id`,
        [monitor.id],
      );
      if (resolved.length > 0) resolvedIncidentId = resolved[0].id;
    }

    // ── 3. Slow-response incident management ──────────────────────────────────
    if (isSlow && !isSuppressed) {
      const { rows: openSlow } = await client.query(
        `SELECT id FROM uptime_incidents
         WHERE monitor_id = $1 AND cause = 'slow_response' AND resolved_at IS NULL LIMIT 1`,
        [monitor.id],
      );
      if (openSlow.length === 0) {
        const { rows: slowInc } = await client.query(
          `INSERT INTO uptime_incidents
             (monitor_id, cause, first_error_message, affected_checks)
           VALUES ($1, 'slow_response', $2, 1)
           RETURNING id`,
          [monitor.id, `${result.responseTimeMs}ms exceeded ${monitor.slow_response_threshold_ms}ms threshold`],
        );
        newSlowIncidentId = slowInc[0].id;
      } else {
        await client.query(
          `UPDATE uptime_incidents
           SET affected_checks = COALESCE(affected_checks, 1) + 1
           WHERE id = $1`,
          [openSlow[0].id],
        );
      }
    } else if ((result.success || isSuppressed) && monitor.slow_response_alert_enabled) {
      const { rows: resolvedSlow } = await client.query(
        `UPDATE uptime_incidents
         SET resolved_at = NOW()
         WHERE monitor_id = $1 AND cause = 'slow_response' AND resolved_at IS NULL
         RETURNING id`,
        [monitor.id],
      );
      if (resolvedSlow.length > 0) resolvedSlowIncidentId = resolvedSlow[0].id;
    }

    // ── 4. Update monitor status ──────────────────────────────────────────────
    await client.query(
      "UPDATE uptime_monitors SET status = $2, checking_at = NULL, updated_at = NOW() WHERE id = $1",
      [monitor.id, nextStatus],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("[Uptime Cron] persistCheck error:", error.message);
    throw error;
  } finally {
    client.release();
  }

  // ── 5. Activity logging — AFTER commit, best-effort, never blocks ──────────
  const loc = monitor.location ?? "default";
  if (newIncidentId) {
    await logActivity(newIncidentId, checkLogId, "failure_detected",
      result.errorMessage ?? `${result.cause} detected`,
      result.statusCode, result.responseTimeMs, loc);
    await dispatchIncidentTeamAlerts({ monitor, incidentId: newIncidentId, eventType: "down", result });
    await dispatchIncidentIntegrationAlerts({ monitor, incidentId: newIncidentId, eventType: "down", result });
  }
  if (updatedIncidentId) {
    await logActivity(updatedIncidentId, checkLogId, "failure_confirmed",
      result.errorMessage ?? `${result.cause} confirmed`,
      result.statusCode, result.responseTimeMs, loc);
    await dispatchIncidentTeamAlerts({ monitor, incidentId: updatedIncidentId, eventType: "repeat", result });
  }
  if (resolvedIncidentId) {
    await logActivity(resolvedIncidentId, checkLogId, "resolved",
      "Incident resolved — monitor is back up",
      result.statusCode, result.responseTimeMs, loc);
    await dispatchIncidentTeamAlerts({ monitor, incidentId: resolvedIncidentId, eventType: "resolved", result });
    await dispatchIncidentIntegrationAlerts({ monitor, incidentId: resolvedIncidentId, eventType: "resolved", result });
  }
  if (newSlowIncidentId) {
    await logActivity(newSlowIncidentId, checkLogId, "slow_detected",
      `${result.responseTimeMs}ms exceeded ${monitor.slow_response_threshold_ms}ms threshold`,
      result.statusCode, result.responseTimeMs, loc);
  }
  if (resolvedSlowIncidentId) {
    await logActivity(resolvedSlowIncidentId, checkLogId, "slow_resolved",
      "Response time returned to normal",
      result.statusCode, result.responseTimeMs, loc);
  }
}

export function isAutoNativeProberEnabled() {
  if (dynamicAutoNativeOverride !== null) {
    return dynamicAutoNativeOverride;
  }
  const val = String(process.env.AUTO_NATIVE_PROBER ?? process.env.autonativeprober ?? "").toLowerCase().trim();
  return val === "true" || val === "1";
}

export function setAutoNativeProber(enabled) {
  dynamicAutoNativeOverride = !!enabled;
  if (dynamicAutoNativeOverride) {
    startUptimeCronScheduler();
    nudgeUptimeScheduler();
  } else if (scheduler) {
    clearTimeout(scheduler);
    scheduler = null;
    console.log("[Uptime Cron] AUTO_NATIVE_PROBER dynamically disabled. Scheduler halted.");
  }
  return isAutoNativeProberEnabled();
}

let lastEngineHealthCheck = 0;
let cachedEngineStatus = { alive: false, error: null };

export async function checkGoEngineHealth(force = false) {
  const now = Date.now();
  if (!force && (now - lastEngineHealthCheck < 5000)) {
    return cachedEngineStatus;
  }

  const adminUrl = process.env.GO_ENGINE_ADMIN_URL || "http://127.0.0.1:9101";
  const token = process.env.GO_ENGINE_ADMIN_TOKEN || "canary-secret-token-12345";

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 800);
    const headers = {};
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await fetch(`${adminUrl}/metrics`, {
      method: "GET",
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    // If HTTP 200 or HTTP 401, server process is active
    if (res.status === 200 || res.status === 401) {
      cachedEngineStatus = { alive: true, error: null };
    } else {
      cachedEngineStatus = { alive: false, error: `Engine returned status ${res.status}` };
    }
  } catch (err) {
    cachedEngineStatus = { alive: false, error: err.message };
  }
  lastEngineHealthCheck = now;
  return cachedEngineStatus;
}

export async function getProberSystemStatus() {
  const autoNative = isAutoNativeProberEnabled();
  const engineHealth = await checkGoEngineHealth();

  if (engineHealth.alive) {
    return {
      healthy: true,
      engine_status: "online",
      active_prober: "go_engine",
      auto_native_prober: autoNative,
      message: "Go Uptime Engine is running and actively probing monitors.",
    };
  }

  if (autoNative) {
    return {
      healthy: true,
      engine_status: "offline",
      active_prober: "node_fallback",
      auto_native_prober: true,
      warning: "Go Uptime Engine is offline. Automatic fallback to Node.js native prober is active.",
    };
  }

  return {
    healthy: false,
    engine_status: "offline",
    active_prober: "none",
    auto_native_prober: false,
    error: "Go Uptime Engine is offline and AUTO_NATIVE_PROBER is disabled. Checks are NOT currently running.",
  };
}

export async function runUptimeCronTick() {
  if (running) return;

  const autoNative = isAutoNativeProberEnabled();
  if (!autoNative) {
    // If AUTO_NATIVE_PROBER is false, Node.js tick must never execute prober checks
    return;
  }

  // If AUTO_NATIVE_PROBER is true: check whether Go engine is healthy
  const engineHealth = await checkGoEngineHealth();
  if (engineHealth.alive) {
    // Go engine is active. Only claim non-engine monitors (if any) or skip entirely
    return;
  }

  // Go engine is offline and autoNative is true => fallback mode
  running = true;
  let totalProcessed = 0;
  try {
    await refreshMaintenanceCache();
    let claimedCount = 0;
    let batchIterations = 0;

    // Drain backlog in chunks of 100 up to 5 iterations (500 monitors max per tick)
    do {
      const monitors = await claimDueMonitors(true);
      claimedCount = monitors.length;
      totalProcessed += claimedCount;
      if (claimedCount > 0) {
        await Promise.allSettled(monitors.map(async (monitor) => {
          let result;
          if (monitor.monitor_type === "ping") {
            result = await runPingCheck(monitor);
          } else if (monitor.monitor_type === "port") {
            result = await runPortCheck(monitor);
          } else if (monitor.monitor_type === "dns") {
            result = await runDnsCheck(monitor);
          } else if (monitor.monitor_type === "udp") {
            result = await runUdpCheck(monitor);
          } else {
            result = await runHttpCheck(monitor);
          }
          return persistCheck(monitor, result);
        }));
      }
      batchIterations++;
    } while (claimedCount === 100 && batchIterations < 5);

    if (totalProcessed > 0) {
      await flushBuffers();
    }
  } catch (error) {
    console.error("[Uptime Cron] Error in runUptimeCronTick fallback:", error);
  } finally {
    running = false;
  }
}

let alertSweepTimer = null;
let schedulingNextTick = false;

async function computeNextTickDelayMs() {
  try {
    const { rows } = await uptimeDb.query(
      `SELECT EXTRACT(EPOCH FROM (
         MIN(COALESCE(last_checked_at + (interval_seconds * INTERVAL '1 second'), NOW())) - NOW()
       )) * 1000 AS remaining_ms
       FROM uptime_monitors
       WHERE is_paused = FALSE
         AND monitor_type != 'heartbeat'
         AND (checking_at IS NULL OR checking_at < NOW() - INTERVAL '2 minutes')`
    );
    const raw = rows[0]?.remaining_ms;
    if (raw === null || raw === undefined) return MAX_IDLE_POLL_MS;
    const remainingMs = Number(raw);
    if (!Number.isFinite(remainingMs)) return MAX_IDLE_POLL_MS;
    // Add +25ms cushion so timer jitter never wakes slightly before Postgres NOW() >= next_due
    return Math.max(50, Math.min(Math.ceil(remainingMs) + 25, MAX_IDLE_POLL_MS));
  } catch {
    return MAX_IDLE_POLL_MS;
  }
}

async function scheduleNextTick() {
  if (schedulingNextTick || !isAutoNativeProberEnabled()) return;
  schedulingNextTick = true;
  try {
    const delayMs = await computeNextTickDelayMs();
    if (!isAutoNativeProberEnabled()) return;
    if (scheduler) {
      clearTimeout(scheduler);
      scheduler = null;
    }
    scheduler = setTimeout(async () => {
      scheduler = null;
      await runUptimeCronTick();
      void scheduleNextTick();
    }, delayMs);
    if (typeof scheduler.unref === "function") scheduler.unref();
  } finally {
    schedulingNextTick = false;
  }
}

export function nudgeUptimeScheduler() {
  if (!isAutoNativeProberEnabled()) return;
  if (scheduler) {
    clearTimeout(scheduler);
    scheduler = null;
  }
  void (async () => {
    await runUptimeCronTick();
    await scheduleNextTick();
  })();
}

export function startUptimeCronScheduler() {
  if (!alertSweepTimer) {
    void Promise.all([dispatchPendingIncidentAlerts(), dispatchPendingIntegrationAlerts()]);
    alertSweepTimer = setInterval(() => {
      void dispatchPendingIncidentAlerts();
      void dispatchPendingIntegrationAlerts();
    }, 15000);
  }

  const autoNative = isAutoNativeProberEnabled();
  if (!autoNative) {
    console.log("[Uptime Cron] AUTO_NATIVE_PROBER is disabled (false). Node.js native prober scheduler will NOT run.");
    if (scheduler) {
      clearTimeout(scheduler);
      scheduler = null;
    }
    return;
  }

  if (scheduler || running || schedulingNextTick) return;
  console.log("[Uptime Cron] AUTO_NATIVE_PROBER is enabled (true). Punctual deadline scheduler started.");
  nudgeUptimeScheduler();
}

