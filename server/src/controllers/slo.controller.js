import mongoose from 'mongoose';
import { pool } from '../config/postgres.js';
import { clickhouse } from '../config/clickhouse.js';
import { ch as uptimeCh } from '../utils/clickhouse.js';
import Monitor from '../models/Monitor.js';
import MonitorCheck from '../models/MonitorCheck.js';
import { invalidatePublicStatusCache } from './status.controller.js';

const ALLOWED_SLO_TYPES = new Set(['uptime', 'success_rate', 'latency']);
const ALLOWED_METRIC_SOURCES = new Set(['synthetic_checks', 'metrics_minutely']);

function normalizeSloPayload(body, existing = null) {
  const name = String(body.name ?? existing?.name ?? '').trim();
  const type = ALLOWED_SLO_TYPES.has(body.type) ? body.type : (existing?.type || 'uptime');
  const metric_source = ALLOWED_METRIC_SOURCES.has(body.metric_source)
    ? body.metric_source
    : (existing?.metric_source || (type === 'uptime' ? 'synthetic_checks' : 'metrics_minutely'));

  const rawTarget = body.target_percentage !== undefined ? Number(body.target_percentage) : Number(existing?.target_percentage ?? 99.9);
  const target_percentage = Number.isFinite(rawTarget) ? Math.min(100, Math.max(1, rawTarget)) : 99.9;

  const rawWindow = body.window_days !== undefined ? parseInt(body.window_days, 10) : Number(existing?.window_days ?? 30);
  const window_days = Number.isFinite(rawWindow) ? Math.min(365, Math.max(1, rawWindow)) : 30;

  let latency_threshold_ms = existing?.latency_threshold_ms ?? null;
  if (type === 'latency') {
    const rawLat = body.latency_threshold_ms !== undefined && body.latency_threshold_ms !== null && body.latency_threshold_ms !== ''
      ? parseInt(body.latency_threshold_ms, 10)
      : Number(existing?.latency_threshold_ms || 300);
    latency_threshold_ms = Number.isFinite(rawLat) && rawLat > 0 ? rawLat : 300;
  } else if (body.latency_threshold_ms !== undefined) {
    latency_threshold_ms = null;
  }

  const enabled = body.enabled !== undefined ? Boolean(body.enabled) : (existing?.enabled ?? true);
  return { name, type, target_percentage, window_days, metric_source, latency_threshold_ms, enabled };
}

async function evaluateSyntheticSource(projectId, windowDays, type, latencyThresholdMs) {
  const windowStart = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
  let total = 0;
  let failed = 0;
  const latencies = [];
  let dataSourceUsed = 'none';

  // 1. MongoDB MonitorCheck records (primary runtime uptime store)
  try {
    const pidFilter = mongoose.Types.ObjectId.isValid(projectId)
      ? { $in: [new mongoose.Types.ObjectId(projectId), String(projectId)] }
      : String(projectId);
    const checks = await MonitorCheck.find(
      { projectId: pidFilter, checkedAt: { $gte: windowStart } },
      { status: 1, statusCode: 1, responseTimeMs: 1 }
    ).lean();

    if (checks.length > 0) {
      dataSourceUsed = 'monitor_checks';
      for (const c of checks) {
        total += 1;
        const ms = typeof c.responseTimeMs === 'number' && c.responseTimeMs >= 0 ? c.responseTimeMs : null;
        if (ms !== null) latencies.push(ms);
        const isHttpUp = c.statusCode != null ? c.statusCode < 400 : c.status === 'online';
        if (type === 'latency') {
          if (ms === null || ms > latencyThresholdMs || !isHttpUp) failed += 1;
        } else if (type === 'success_rate') {
          if (c.status !== 'online' || !isHttpUp) failed += 1;
        } else {
          if (c.status === 'offline' || !isHttpUp) failed += 1;
        }
      }
    }
  } catch (err) {
    console.warn('[SLO] Mongo MonitorCheck query skipped:', err.message);
  }

  // 2. Fallback: Uptime ClickHouse telemetry by monitor UUID
  if (total === 0 && process.env.UPTIMER_CLICKHOUSE_HTTP_URL) {
    try {
      const pidFilter = mongoose.Types.ObjectId.isValid(projectId)
        ? { $in: [new mongoose.Types.ObjectId(projectId), String(projectId)] }
        : String(projectId);
      const monitors = await Monitor.find({ projectId: pidFilter, uptimeMonitorId: { $ne: null } }, { uptimeMonitorId: 1 }).lean();
      const uuidIds = monitors.map((m) => String(m.uptimeMonitorId)).filter(Boolean);
      if (uuidIds.length > 0) {
        const rs = await uptimeCh.query({
          query: `
            SELECT
              count() AS total_checks,
              countIf(success = 0 OR status_code >= 400 OR status_code = 0) AS failed_checks,
              countIf(success = 0 OR status_code >= 400 OR response_time_ms > {threshold: UInt32}) AS slow_checks,
              avg(response_time_ms) AS avg_ms,
              quantile(0.95)(response_time_ms) AS p95_ms
            FROM uptime_checks_telemetry
            WHERE toString(monitor_id) IN ({ids: Array(String)})
              AND checked_at >= now() - INTERVAL {windowDays: UInt32} DAY
          `,
          query_params: { ids: uuidIds, windowDays, threshold: latencyThresholdMs || 300 },
          format: 'JSONEachRow',
        });
        const rows = await rs.json();
        const cnt = Number(rows?.[0]?.total_checks || 0);
        if (cnt > 0) {
          dataSourceUsed = 'uptime_clickhouse';
          total = cnt;
          failed = type === 'latency' ? Number(rows[0].slow_checks || 0) : Number(rows[0].failed_checks || 0);
          return {
            total,
            failed,
            avgLatencyMs: Number.isFinite(Number(rows[0].avg_ms)) ? Math.round(Number(rows[0].avg_ms)) : null,
            p95LatencyMs: Number.isFinite(Number(rows[0].p95_ms)) ? Math.round(Number(rows[0].p95_ms)) : null,
            dataSourceUsed,
          };
        }
      }
    } catch (err) {
      console.warn('[SLO] Uptime ClickHouse query skipped:', err.message);
    }
  }

  // 3. Fallback: PostgreSQL synthetic_checks table
  if (total === 0) {
    try {
      const pgRes = await pool.query(
        `
          SELECT
            COUNT(*) AS total_checks,
            COUNT(*) FILTER (WHERE status_code >= 400 OR status_code IS NULL) AS failed_checks,
            COUNT(*) FILTER (WHERE status_code >= 400 OR status_code IS NULL OR latency_ms IS NULL OR latency_ms > $3) AS slow_checks,
            AVG(latency_ms) AS avg_ms,
            PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms) FILTER (WHERE latency_ms IS NOT NULL) AS p95_ms
          FROM synthetic_checks
          WHERE project_id = $1
            AND checked_at >= NOW() - ($2::int * INTERVAL '1 day')
        `,
        [projectId, windowDays, latencyThresholdMs || 300]
      );
      const cnt = parseInt(pgRes.rows[0]?.total_checks, 10) || 0;
      if (cnt > 0) {
        dataSourceUsed = 'postgres_synthetic_checks';
        total = cnt;
        failed = type === 'latency'
          ? parseInt(pgRes.rows[0].slow_checks, 10) || 0
          : parseInt(pgRes.rows[0].failed_checks, 10) || 0;
        return {
          total,
          failed,
          avgLatencyMs: pgRes.rows[0].avg_ms != null ? Math.round(Number(pgRes.rows[0].avg_ms)) : null,
          p95LatencyMs: pgRes.rows[0].p95_ms != null ? Math.round(Number(pgRes.rows[0].p95_ms)) : null,
          dataSourceUsed,
        };
      }
    } catch {}
  }

  let avgLatencyMs = null;
  let p95LatencyMs = null;
  if (latencies.length > 0) {
    latencies.sort((a, b) => a - b);
    avgLatencyMs = Math.round(latencies.reduce((s, v) => s + v, 0) / latencies.length);
    p95LatencyMs = Math.round(latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))]);
  }

  return { total, failed, avgLatencyMs, p95LatencyMs, dataSourceUsed };
}

async function evaluateTelemetrySource(projectId, windowDays, type, latencyThresholdMs) {
  const rs = await clickhouse.query({
    query: `
      SELECT
        count() AS total_requests,
        countIf(status_code = 2 OR toInt32OrZero(toString(attributes['http.status_code'])) >= 500) AS total_errors,
        countIf(duration_ms >= 0 AND duration_ms < 3600000 AND duration_ms > {threshold: Float64}) AS total_slow_requests,
        avgIf(duration_ms, duration_ms >= 0 AND duration_ms < 3600000) AS avg_ms,
        quantileIf(0.95)(duration_ms, duration_ms >= 0 AND duration_ms < 3600000) AS p95_ms
      FROM spans
      WHERE project_id = {projectId: String}
        AND start_time >= now() - INTERVAL {windowDays: UInt32} DAY
    `,
    query_params: { projectId, windowDays, threshold: Number(latencyThresholdMs || 300) },
    format: 'JSONEachRow',
  });
  const rows = await rs.json();
  const total = Number(rows?.[0]?.total_requests || 0);
  const failed = type === 'latency'
    ? Number(rows?.[0]?.total_slow_requests || 0)
    : Number(rows?.[0]?.total_errors || 0);
  const avgLatencyMs = Number.isFinite(Number(rows?.[0]?.avg_ms)) && total > 0 ? Math.round(Number(rows[0].avg_ms)) : null;
  const p95LatencyMs = Number.isFinite(Number(rows?.[0]?.p95_ms)) && total > 0 ? Math.round(Number(rows[0].p95_ms)) : null;

  return {
    total,
    failed,
    avgLatencyMs,
    p95LatencyMs,
    dataSourceUsed: total > 0 ? 'clickhouse_spans' : 'none',
  };
}

export const getStatusPageConfig = async (req, res) => {
  try {
    const { projectId } = req.params;
    const result = await pool.query(
      `SELECT * FROM status_pages WHERE project_id = $1`, 
      [projectId]
    );
    if (result.rows.length === 0) {
      // Return a default config representation if not created yet
      return res.json({
        enabled: false,
        slug: null,
        title: '',
        description: '',
        show_uptime_history: true,
        show_incidents: true
      });
    }
    invalidatePublicStatusCache();
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch status page config' });
  }
};

export const updateStatusPageConfig = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { enabled, slug, title, description, show_uptime_history, show_incidents } = req.body;
    
    // Check if it exists
    const existing = await pool.query(`SELECT id FROM status_pages WHERE project_id = $1`, [projectId]);
    
    let result;
    if (existing.rows.length === 0) {
      result = await pool.query(`
        INSERT INTO status_pages (project_id, enabled, slug, title, description, show_uptime_history, show_incidents)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
      `, [projectId, enabled, slug || null, title, description, show_uptime_history, show_incidents]);
    } else {
      result = await pool.query(`
        UPDATE status_pages 
        SET enabled = $2, slug = $3, title = $4, description = $5, 
            show_uptime_history = $6, show_incidents = $7, updated_at = NOW()
        WHERE project_id = $1
        RETURNING *
      `, [projectId, enabled, slug || null, title, description, show_uptime_history, show_incidents]);
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    // Unique violation for slug
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Slug is already taken' });
    }
    res.status(500).json({ error: 'Failed to update status page config' });
  }
};

export const getSLOs = async (req, res) => {
  try {
    const { projectId } = req.params;
    const result = await pool.query(
      `SELECT * FROM service_level_objectives WHERE project_id = $1 ORDER BY created_at DESC`, 
      [projectId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('getSLOs ERROR:', err);
    res.status(500).json({ error: 'Failed to fetch SLOs', details: err.message });
  }
};

export const createSLO = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { name, type, target_percentage, window_days, metric_source, latency_threshold_ms, enabled } = normalizeSloPayload(req.body);
    if (!name) {
      return res.status(400).json({ error: 'SLO name is required.' });
    }

    const existing = await pool.query(
      `SELECT id FROM service_level_objectives WHERE project_id = $1 AND LOWER(name) = LOWER($2) LIMIT 1`,
      [projectId, name]
    );
    if (existing.rows.length) {
      return res.status(409).json({ error: 'An SLO with this name already exists for this project.' });
    }
    
    const result = await pool.query(`
      INSERT INTO service_level_objectives (
        project_id, name, type, target_percentage, window_days, metric_source, latency_threshold_ms, enabled
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [projectId, name, type, target_percentage, window_days, metric_source, latency_threshold_ms, enabled]);
    
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create SLO' });
  }
};

export const updateSLO = async (req, res) => {
  try {
    const { projectId, sloId } = req.params;
    const currentRes = await pool.query(
      `SELECT * FROM service_level_objectives WHERE project_id = $1 AND id = $2`,
      [projectId, sloId]
    );
    if (currentRes.rows.length === 0) {
      return res.status(404).json({ error: 'SLO not found' });
    }

    const existingSlo = currentRes.rows[0];
    const next = normalizeSloPayload(req.body, existingSlo);
    if (!next.name) {
      return res.status(400).json({ error: 'SLO name is required.' });
    }

    const dup = await pool.query(
      `SELECT id FROM service_level_objectives WHERE project_id = $1 AND LOWER(name) = LOWER($2) AND id <> $3 LIMIT 1`,
      [projectId, next.name, sloId]
    );
    if (dup.rows.length) {
      return res.status(409).json({ error: 'An SLO with this name already exists for this project.' });
    }

    const updated = await pool.query(
      `
        UPDATE service_level_objectives
        SET name = $3,
            type = $4,
            target_percentage = $5,
            window_days = $6,
            metric_source = $7,
            latency_threshold_ms = $8,
            enabled = $9,
            updated_at = NOW()
        WHERE project_id = $1 AND id = $2
        RETURNING *
      `,
      [
        projectId,
        sloId,
        next.name,
        next.type,
        next.target_percentage,
        next.window_days,
        next.metric_source,
        next.latency_threshold_ms,
        next.enabled
      ]
    );

    res.json(updated.rows[0]);
  } catch (err) {
    console.error('updateSLO ERROR:', err);
    res.status(500).json({ error: 'Failed to update SLO' });
  }
};

export const deleteSLO = async (req, res) => {
  try {
    const { projectId, sloId } = req.params;
    await pool.query(
      `DELETE FROM service_level_objectives WHERE project_id = $1 AND id = $2`, 
      [projectId, sloId]
    );
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete SLO' });
  }
};

export const getSLOStatus = async (req, res) => {
  try {
    const { projectId, sloId } = req.params;
    const sloRes = await pool.query(`SELECT * FROM service_level_objectives WHERE project_id = $1 AND id = $2`, [projectId, sloId]);
    if (sloRes.rows.length === 0) return res.status(404).json({ error: 'SLO not found' });
    
    const slo = sloRes.rows[0];
    const windowDays = slo.window_days || 30;
    const targetPercentage = parseFloat(slo.target_percentage);
    
    // Total minutes in window
    const totalMinutes = windowDays * 24 * 60;
    const allowedFailurePercentage = Math.max(0, 100 - targetPercentage);
    const allowedDowntimeMinutes = totalMinutes * (allowedFailurePercentage / 100);
    
    let stats = { total: 0, failed: 0, avgLatencyMs: null, p95LatencyMs: null, dataSourceUsed: 'none' };
    if (slo.metric_source === 'synthetic_checks') {
      stats = await evaluateSyntheticSource(projectId, windowDays, slo.type, slo.latency_threshold_ms || 300);
    } else {
      stats = await evaluateTelemetrySource(projectId, windowDays, slo.type, slo.latency_threshold_ms || 300);
    }

    const hasData = stats.total > 0;
    const actualSuccessPercentage = hasData
      ? ((stats.total - stats.failed) / stats.total) * 100
      : 100;
    const actualFailurePercentage = Math.max(0, 100 - actualSuccessPercentage);
    
    let budgetUsed = 0;
    if (allowedFailurePercentage > 0) {
      budgetUsed = (actualFailurePercentage / allowedFailurePercentage) * 100;
    } else if (actualFailurePercentage > 0) {
      budgetUsed = 100;
    }
    
    const budgetRemaining = Math.min(100, 100 - budgetUsed);
    const usedDowntimeMinutes = totalMinutes * (actualFailurePercentage / 100);
    const remainingDowntimeMinutes = allowedDowntimeMinutes - usedDowntimeMinutes;

    const burnRate = allowedFailurePercentage > 0
      ? (actualFailurePercentage / allowedFailurePercentage)
      : (actualFailurePercentage > 0 ? 999 : 0);

    let budgetExhaustionDays = null;
    if (hasData && burnRate > 1 && budgetRemaining > 0) {
      budgetExhaustionDays = Math.max(1, Math.round(windowDays / burnRate));
    }
    
    res.json({
      slo,
      hasData,
      isMet: actualSuccessPercentage >= targetPercentage,
      totalSamples: stats.total,
      failedSamples: stats.failed,
      avgLatencyMs: stats.avgLatencyMs,
      p95LatencyMs: stats.p95LatencyMs,
      dataSourceUsed: stats.dataSourceUsed,
      allowedDowntimeMinutes,
      usedDowntimeMinutes,
      remainingDowntimeMinutes,
      budgetRemainingPercentage: budgetRemaining,
      budgetUsedPercentage: budgetUsed,
      actualSuccessPercentage,
      burnRate,
      budgetExhaustionDays
    });
    
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to calculate SLO status' });
  }
};
