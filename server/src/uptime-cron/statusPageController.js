import { uptimeDb } from "./db.js";
import jwt from "jsonwebtoken";
import { requireUptimeAccess } from "./teamController.js";

// Helper for auth check
const owner = (req) => {
  if (!req.user || !req.user.userId) throw new Error("Unauthorized");
  return req.user.userId;
};

let ensureColumnsPromise = null;
async function ensureStatusPageMonitorColumns() {
  if (!ensureColumnsPromise) {
    ensureColumnsPromise = uptimeDb
      .query(
        `ALTER TABLE uptime_status_page_monitors
           ADD COLUMN IF NOT EXISTS display_name TEXT,
           ADD COLUMN IF NOT EXISTS description TEXT;
         ALTER TABLE uptime_status_pages
           ADD COLUMN IF NOT EXISTS publish_status TEXT,
           ADD COLUMN IF NOT EXISTS requested_by_user_id TEXT,
           ADD COLUMN IF NOT EXISTS requested_at TIMESTAMPTZ,
           ADD COLUMN IF NOT EXISTS approved_by_user_id TEXT,
           ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
         UPDATE uptime_status_pages
         SET publish_status = CASE WHEN is_public THEN 'published' ELSE 'draft' END
         WHERE publish_status IS NULL;`
      )
      .catch((err) => {
        ensureColumnsPromise = null;
        throw err;
      });
  }
  await ensureColumnsPromise;
}

function normalizeMonitorEntries(monitorsInput, monitorIdsInput) {
  const seen = new Set();
  const entries = [];

  if (Array.isArray(monitorsInput)) {
    for (const item of monitorsInput) {
      const monitorId = item && typeof item === "object" ? item.monitor_id : null;
      if (!monitorId || seen.has(monitorId)) continue;
      seen.add(monitorId);
      entries.push({
        monitor_id: monitorId,
        display_name:
          typeof item.display_name === "string" && item.display_name.trim()
            ? item.display_name.trim()
            : null,
        description:
          typeof item.description === "string" && item.description.trim()
            ? item.description.trim()
            : null,
      });
    }
    return entries;
  }

  if (Array.isArray(monitorIdsInput)) {
    for (const monitorId of monitorIdsInput) {
      if (!monitorId || seen.has(monitorId)) continue;
      seen.add(monitorId);
      entries.push({
        monitor_id: monitorId,
        display_name: null,
        description: null,
      });
    }
  }

  return entries;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeSlug(raw) {
  if (typeof raw !== "string") return "";
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function isSlugTaken(normalizedSlug, excludeId = null) {
  if (!normalizedSlug) return false;
  if (excludeId && UUID_REGEX.test(excludeId)) {
    const res = await uptimeDb.query(
      `SELECT 1 FROM uptime_status_pages WHERE LOWER(slug) = LOWER($1) AND id <> $2 LIMIT 1`,
      [normalizedSlug, excludeId]
    );
    return res.rowCount > 0;
  }
  const res = await uptimeDb.query(
    `SELECT 1 FROM uptime_status_pages WHERE LOWER(slug) = LOWER($1) LIMIT 1`,
    [normalizedSlug]
  );
  return res.rowCount > 0;
}

async function findAvailableSlugSuggestion(baseSlug, excludeId = null) {
  const cleanBase = normalizeSlug(baseSlug) || "status";
  for (let suffix = 2; suffix <= 20; suffix++) {
    const candidate = `${cleanBase}-${suffix}`;
    if (!(await isSlugTaken(candidate, excludeId))) {
      return candidate;
    }
  }
  return `${cleanBase}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * GET /api/uptime-cron/status-pages/check-slug?slug=...&excludeId=...
 */
export async function checkStatusPageSlug(req, res) {
  try {
    await ensureStatusPageMonitorColumns();
    const rawSlug = typeof req.query.slug === "string" ? req.query.slug : "";
    const excludeId = typeof req.query.excludeId === "string" ? req.query.excludeId : null;
    const normalized = normalizeSlug(rawSlug);

    if (!normalized) {
      return res.json({
        slug: "",
        valid: false,
        available: false,
        suggestion: null,
      });
    }

    const taken = await isSlugTaken(normalized, excludeId);
    const suggestion = taken ? await findAvailableSlugSuggestion(normalized, excludeId) : null;

    res.json({
      slug: normalized,
      valid: true,
      available: !taken,
      suggestion,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

/**
 * GET /api/uptime-cron/status-pages
 * List all status pages for a user
 */
export async function getStatusPages(req, res) {
  try {
    await ensureStatusPageMonitorColumns();
    const ctx = await requireUptimeAccess(req, res, "viewer");
    if (!ctx) return;
    const userId = ctx.targetOwnerId;
    const result = await uptimeDb.query(
      `SELECT sp.*, 
        COALESCE(json_agg(
          json_build_object(
            'id', m.id,
            'monitor_id', spm.monitor_id,
            'monitor_type', m.monitor_type,
            'url', m.url,
            'target_host', m.target_host,
            'dns_hostname', m.dns_hostname,
            'display_name', spm.display_name,
            'description', spm.description,
            'status', COALESCE(hs.status, m.status)
          ) ORDER BY spm.sort_order ASC
        ) FILTER (WHERE spm.monitor_id IS NOT NULL), '[]'::json) as monitors
       FROM uptime_status_pages sp
       LEFT JOIN uptime_status_page_monitors spm ON spm.status_page_id = sp.id
       LEFT JOIN uptime_monitors m ON m.id = spm.monitor_id
       LEFT JOIN uptime_heartbeat_state hs ON hs.id = m.id AND m.monitor_type = 'heartbeat'
       WHERE sp.user_id = $1
       GROUP BY sp.id
       ORDER BY sp.created_at DESC`,
      [userId]
    );
    res.json({ status_pages: result.rows, workspace_role: ctx.role, workspace_team_name: ctx.teamName, is_owner: ctx.isOwner });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

/**
 * GET /api/uptime-cron/status-pages/:id
 */
export async function getStatusPage(req, res) {
  try {
    await ensureStatusPageMonitorColumns();
    const ctx = await requireUptimeAccess(req, res, "viewer");
    if (!ctx) return;
    const userId = ctx.targetOwnerId;
    const { id } = req.params;
    
    const result = await uptimeDb.query(
      `SELECT sp.*, 
        COALESCE(json_agg(
          json_build_object(
            'id', m.id,
            'monitor_id', spm.monitor_id,
            'monitor_type', m.monitor_type,
            'url', m.url,
            'target_host', m.target_host,
            'dns_hostname', m.dns_hostname,
            'display_name', spm.display_name,
            'description', spm.description,
            'status', COALESCE(hs.status, m.status),
            'sort_order', spm.sort_order
          ) ORDER BY spm.sort_order ASC
        ) FILTER (WHERE spm.monitor_id IS NOT NULL), '[]'::json) as monitors
       FROM uptime_status_pages sp
       LEFT JOIN uptime_status_page_monitors spm ON spm.status_page_id = sp.id
       LEFT JOIN uptime_monitors m ON m.id = spm.monitor_id
       LEFT JOIN uptime_heartbeat_state hs ON hs.id = m.id AND m.monitor_type = 'heartbeat'
       WHERE sp.id = $1 AND sp.user_id = $2
       GROUP BY sp.id`,
      [id, userId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Status page not found" });
    }
    
    res.json({
      status_page: result.rows[0],
      workspace_role: ctx.role,
      workspace_team_name: ctx.teamName,
      is_owner: ctx.isOwner,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

/**
 * POST /api/uptime-cron/status-pages
 */
export async function createStatusPage(req, res) {
  const { title, slug, monitors, monitor_ids = [], is_public = true, request_publish = false } = req.body;
  const normalizedSlug = normalizeSlug(slug);
  try {
    await ensureStatusPageMonitorColumns();
    const ctx = await requireUptimeAccess(req, res, "editor");
    if (!ctx) return;
    const userId = ctx.targetOwnerId;
    const monitorEntries = normalizeMonitorEntries(monitors, monitor_ids);

    if (!title?.trim() || !normalizedSlug) {
      return res.status(400).json({ error: "Title and a valid URL slug are required" });
    }

    if (await isSlugTaken(normalizedSlug)) {
      const suggestion = await findAvailableSlugSuggestion(normalizedSlug);
      return res.status(400).json({
        error: `The slug "/status-page/${normalizedSlug}" is already taken. Try "${suggestion}" instead.`,
        suggestion,
      });
    }

    const isAdminOrOwner = ctx.role === "owner" || ctx.role === "admin";
    const wantsPublish = Boolean(request_publish) || Boolean(is_public);
    const finalIsPublic = isAdminOrOwner ? Boolean(is_public) : false;
    const publishStatus = isAdminOrOwner
      ? (finalIsPublic ? "published" : "draft")
      : (wantsPublish ? "pending_approval" : "draft");
    const requestedBy = !isAdminOrOwner && publishStatus === "pending_approval" ? String(ctx.callerUserId) : null;
    const approvedBy = isAdminOrOwner && finalIsPublic ? String(ctx.callerUserId) : null;
    const requestedAt = requestedBy ? new Date() : null;
    const approvedAt = approvedBy ? new Date() : null;

    // Insert status page
    const insertRes = await uptimeDb.query(
      `INSERT INTO uptime_status_pages (
         user_id, title, slug, is_public, publish_status,
         requested_by_user_id, requested_at, approved_by_user_id, approved_at
       )
       VALUES ($1, $2, $3, $4, $5, $6::text, $7::timestamptz, $8::text, $9::timestamptz)
       RETURNING *`,
      [userId, title.trim(), normalizedSlug, finalIsPublic, publishStatus, requestedBy, requestedAt, approvedBy, approvedAt]
    );
    const newPage = insertRes.rows[0];

    // Insert monitors
    for (let i = 0; i < monitorEntries.length; i++) {
      const entry = monitorEntries[i];
      await uptimeDb.query(
        `INSERT INTO uptime_status_page_monitors (status_page_id, monitor_id, sort_order, display_name, description)
         VALUES ($1, $2, $3, $4, $5)`,
        [newPage.id, entry.monitor_id, i, entry.display_name, entry.description]
      );
    }

    res.json({ status_page: newPage });
  } catch (error) {
    // Handle unique constraint error for concurrent requests with same slug
    if (error.code === '23505') {
      const suggestion = await findAvailableSlugSuggestion(normalizedSlug || "status").catch(() => null);
      return res.status(400).json({
        error: suggestion
          ? `That URL slug is already taken. Try "${suggestion}" instead.`
          : "That URL slug is already taken",
        suggestion,
      });
    }
    res.status(500).json({ error: error.message });
  }
}

/**
 * PUT /api/uptime-cron/status-pages/:id
 */
export async function updateStatusPage(req, res) {
  const { id } = req.params;
  const { title, slug, monitors, monitor_ids = [], is_public, request_publish } = req.body;
  const hasSlugUpdate = typeof slug === "string";
  const normalizedSlug = hasSlugUpdate ? normalizeSlug(slug) : null;

  try {
    await ensureStatusPageMonitorColumns();
    const ctx = await requireUptimeAccess(req, res, "editor");
    if (!ctx) return;
    const userId = ctx.targetOwnerId;

    // Verify ownership
    const checkRes = await uptimeDb.query(
      `SELECT id, is_public, publish_status FROM uptime_status_pages WHERE id = $1 AND user_id = $2`,
      [id, userId]
    );
    if (checkRes.rowCount === 0) return res.status(404).json({ error: "Status page not found" });
    const existingPage = checkRes.rows[0];

    if (hasSlugUpdate && !normalizedSlug) {
      return res.status(400).json({ error: "Please enter a valid URL slug using letters or numbers" });
    }

    if (normalizedSlug && (await isSlugTaken(normalizedSlug, id))) {
      const suggestion = await findAvailableSlugSuggestion(normalizedSlug, id);
      return res.status(400).json({
        error: `The slug "/status-page/${normalizedSlug}" is already taken. Try "${suggestion}" instead.`,
        suggestion,
      });
    }

    const isAdminOrOwner = ctx.role === "owner" || ctx.role === "admin";
    let nextIsPublic = existingPage.is_public;
    let nextPublishStatus = existingPage.publish_status || (existingPage.is_public ? "published" : "draft");
    let nextRequestedBy = null;

    if (isAdminOrOwner) {
      if (is_public !== undefined) {
        nextIsPublic = Boolean(is_public);
        nextPublishStatus = nextIsPublic ? "published" : "draft";
      }
    } else if (!existingPage.is_public) {
      // Editors cannot self-publish; they can save draft or request admin approval
      nextIsPublic = false;
      if (request_publish === true || is_public === true) {
        nextPublishStatus = "pending_approval";
        nextRequestedBy = ctx.callerUserId;
      } else if (request_publish === false) {
        nextPublishStatus = "draft";
      }
    }

    // Update settings
    const requestedAtUpdate = nextRequestedBy ? new Date() : null;
    await uptimeDb.query(
      `UPDATE uptime_status_pages
       SET title = COALESCE($1, title),
           slug = COALESCE($2, slug),
           is_public = $3,
           publish_status = $4,
           requested_by_user_id = COALESCE($5::text, requested_by_user_id),
           requested_at = COALESCE($6::timestamptz, requested_at),
           updated_at = NOW()
       WHERE id = $7`,
      [typeof title === "string" ? title.trim() : null, normalizedSlug, nextIsPublic, nextPublishStatus, nextRequestedBy ? String(nextRequestedBy) : null, requestedAtUpdate, id]
    );

    if (Array.isArray(req.body.monitors) || Array.isArray(req.body.monitor_ids)) {
      const monitorEntries = normalizeMonitorEntries(monitors, monitor_ids);
      // Re-sync monitors: delete all existing, then insert new ones
      await uptimeDb.query(`DELETE FROM uptime_status_page_monitors WHERE status_page_id = $1`, [id]);
      
      for (let i = 0; i < monitorEntries.length; i++) {
        const entry = monitorEntries[i];
        await uptimeDb.query(
          `INSERT INTO uptime_status_page_monitors (status_page_id, monitor_id, sort_order, display_name, description)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, entry.monitor_id, i, entry.display_name, entry.description]
        );
      }
    }

    res.json({ success: true });
  } catch (error) {
    if (error.code === '23505') {
      const suggestion = await findAvailableSlugSuggestion(normalizedSlug || "status", id).catch(() => null);
      return res.status(400).json({
        error: suggestion
          ? `That URL slug is already taken. Try "${suggestion}" instead.`
          : "That URL slug is already taken",
        suggestion,
      });
    }
    res.status(500).json({ error: error.message });
  }
}

/**
 * POST /api/uptime-cron/status-pages/:id/publish-decision
 * Admin / Owner approves or rejects an editor's status page publish request.
 */
export async function decideStatusPagePublish(req, res) {
  try {
    await ensureStatusPageMonitorColumns();
    const ctx = await requireUptimeAccess(req, res, "admin");
    if (!ctx) return;
    const userId = ctx.targetOwnerId;
    const { id } = req.params;
    const action = String(req.body?.action || "").toLowerCase();
    if (action !== "approve" && action !== "reject") {
      return res.status(400).json({ error: "Invalid action. Must be 'approve' or 'reject'." });
    }

    const approve = action === "approve";
    const { rows } = await uptimeDb.query(
      `UPDATE uptime_status_pages
       SET is_public = $3,
           publish_status = $4,
           approved_by_user_id = $5,
           approved_at = NOW(),
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [id, userId, approve, approve ? "published" : "rejected", ctx.callerUserId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Status page not found" });
    }

    res.json({ status_page: rows[0] });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

/**
 * DELETE /api/uptime-cron/status-pages/:id
 */
export async function deleteStatusPage(req, res) {
  try {
    const ctx = await requireUptimeAccess(req, res, "admin");
    if (!ctx) return;
    const userId = ctx.targetOwnerId;
    const { id } = req.params;
    await uptimeDb.query(`DELETE FROM uptime_status_pages WHERE id = $1 AND user_id = $2`, [id, userId]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

/**
 * GET /api/uptime-cron/status/:slug
 * PUBLIC ENDPOINT
 * Fetches status page info and current uptime stats for the monitors, sanitizing sensitive info.
 */
export async function getPublicStatusPage(req, res) {
  try {
    await ensureStatusPageMonitorColumns();
    const { slug } = req.params;
    
    // 1. Get status page config
    const pageRes = await uptimeDb.query(
      `SELECT id, title, slug, logo_url, brand_color, is_public, user_id 
       FROM uptime_status_pages 
       WHERE LOWER(slug) = LOWER($1)`,
      [slug]
    );

    if (pageRes.rows.length === 0) {
      return res.status(404).json({ error: "Status page not found" });
    }
    
    const page = pageRes.rows[0];
    if (!page.is_public) {
      let isOwner = false;
      try {
        const token = req.cookies[process.env.COOKIE_NAME || "deployai_token"];
        if (token) {
          const decoded = jwt.verify(token, process.env.JWT_SECRET);
          if (decoded.userId === page.user_id) {
            isOwner = true;
          } else {
            const memberRes = await uptimeDb.query(
              `SELECT 1 FROM uptime_team_members WHERE owner_user_id = $1 AND member_user_id = $2 AND seat_type = 'full' AND status = 'active' LIMIT 1`,
              [page.user_id, String(decoded.userId)]
            );
            if (memberRes.rowCount > 0) isOwner = true;
          }
        }
      } catch (e) {
        // invalid token ignored
      }

      if (!isOwner) {
        return res.status(403).json({ error: "This status page is private." });
      }
    }

    // 2. Get monitors with current status (sanitized: display_name & optional description, never raw URL)
    const monitorsRes = await uptimeDb.query(
      `SELECT 
         m.id, 
         COALESCE(
           NULLIF(BTRIM(spm.display_name), ''),
           NULLIF(REGEXP_REPLACE(COALESCE(m.url, m.target_host, m.dns_hostname, ''), '^https?://([^/?#]+).*$', '\\1'), ''),
           COALESCE(m.url, m.target_host, m.dns_hostname, 'Service')
         ) AS display_name,
         NULLIF(BTRIM(spm.description), '') AS description,
         COALESCE(hs.status, m.status) AS status,
         m.interval_seconds,
         COALESCE(hs.last_ping_at, m.last_checked_at) AS last_checked_at,
         spm.sort_order
       FROM uptime_status_page_monitors spm
       JOIN uptime_monitors m ON m.id = spm.monitor_id
       LEFT JOIN uptime_heartbeat_state hs ON hs.id = m.id AND m.monitor_type = 'heartbeat'
       WHERE spm.status_page_id = $1
       ORDER BY spm.sort_order ASC`,
      [page.id]
    );

    const monitors = monitorsRes.rows;

    const windowStr = req.query.window || '30d';
    let intervalStr = '30 days';
    let groupFormat = 'YYYY-MM-DD';
    let useDailyMetrics = false;

    switch (windowStr) {
      case '1h': intervalStr = '1 hour'; groupFormat = 'YYYY-MM-DD HH24:MI'; break;
      case '6h': intervalStr = '6 hours'; groupFormat = 'YYYY-MM-DD HH24:MI'; break;
      case '12h': intervalStr = '12 hours'; groupFormat = 'YYYY-MM-DD HH24:MI'; break;
      case '7d': intervalStr = '7 days'; useDailyMetrics = true; break;
      case '30d': default: intervalStr = '30 days'; useDailyMetrics = true; break;
    }

    // 3. Get history for each monitor based on window
    const monitorIds = monitors.map(m => m.id);
    let historyRows = [];
    if (monitorIds.length > 0) {
      const historyQuery = useDailyMetrics
        ? `SELECT monitor_id, TO_CHAR(date, 'YYYY-MM-DD') as date,
             SUM(successful_checks) * 100.0 / NULLIF(SUM(total_checks), 0) as uptime_percentage
           FROM uptime_daily_metrics
           WHERE monitor_id = ANY($1) AND date >= (NOW() AT TIME ZONE 'UTC')::date - INTERVAL '${intervalStr}'
           GROUP BY monitor_id, date ORDER BY date ASC`
        : `SELECT monitor_id, TO_CHAR(checked_at AT TIME ZONE 'UTC', '${groupFormat}') as date,
             COUNT(*) FILTER (WHERE success OR suppressed_by_window_id IS NOT NULL) * 100.0 / NULLIF(COUNT(*), 0) as uptime_percentage
           FROM uptime_checks_log
           WHERE monitor_id = ANY($1) AND checked_at >= NOW() - INTERVAL '${intervalStr}'
           GROUP BY monitor_id, TO_CHAR(checked_at AT TIME ZONE 'UTC', '${groupFormat}') ORDER BY date ASC`;
           
      const historyRes = await uptimeDb.query(historyQuery, [monitorIds]);
      historyRows = historyRes.rows;
    }

    // 3.5. Get overall uptime per monitor
    let monitorOverall = [];
    if (monitorIds.length > 0) {
      const overallQuery = useDailyMetrics
        ? `SELECT monitor_id, SUM(successful_checks) * 100.0 / NULLIF(SUM(total_checks), 0) as uptime_pct
           FROM uptime_daily_metrics
           WHERE monitor_id = ANY($1) AND date >= (NOW() AT TIME ZONE 'UTC')::date - INTERVAL '${intervalStr}'
           GROUP BY monitor_id`
        : `SELECT monitor_id, COUNT(*) FILTER (WHERE success OR suppressed_by_window_id IS NOT NULL) * 100.0 / NULLIF(COUNT(*), 0) as uptime_pct
           FROM uptime_checks_log
           WHERE monitor_id = ANY($1) AND checked_at >= NOW() - INTERVAL '${intervalStr}'
           GROUP BY monitor_id`;
           
      const monitorOverallRes = await uptimeDb.query(overallQuery, [monitorIds]);
      monitorOverall = monitorOverallRes.rows;
    }

    // Attach history and overall uptime to each monitor
    monitors.forEach(m => {
      m.history = historyRows.filter(h => h.monitor_id === m.id).map(h => ({
        date: h.date,
        uptime_percentage: parseFloat(h.uptime_percentage).toFixed(3)
      }));
      const overall = monitorOverall.find(o => o.monitor_id === m.id);
      m.uptime_overall = overall ? parseFloat(overall.uptime_pct).toFixed(3) : "100.000";
    });

    // 4. Global Aggregate Stats for the 4 Bottom Cards
    let global_metrics = {
      uptime_30d: 0,
      uptime_history: [],
      avg_response_ms: 0,
      response_history: [],
      incidents_30d: 0,
      incidents_history: []
    };

    if (monitorIds.length > 0) {
      // 30-day overall uptime & response time (grouped by day)
      const aggQuery = useDailyMetrics
        ? `SELECT TO_CHAR(date, 'YYYY-MM-DD') as date,
             SUM(successful_checks) * 100.0 / NULLIF(SUM(total_checks), 0) as uptime_pct,
             SUM(total_response_time_ms) / NULLIF(SUM(total_checks), 0) as avg_ms
           FROM uptime_daily_metrics
           WHERE monitor_id = ANY($1) AND date >= (NOW() AT TIME ZONE 'UTC')::date - INTERVAL '${intervalStr}'
           GROUP BY date ORDER BY date ASC`
        : `SELECT TO_CHAR(checked_at AT TIME ZONE 'UTC', '${groupFormat}') as date,
             COUNT(*) FILTER (WHERE success OR suppressed_by_window_id IS NOT NULL) * 100.0 / NULLIF(COUNT(*), 0) as uptime_pct,
             AVG(response_time_ms) as avg_ms
           FROM uptime_checks_log
           WHERE monitor_id = ANY($1) AND checked_at >= NOW() - INTERVAL '${intervalStr}'
           GROUP BY TO_CHAR(checked_at AT TIME ZONE 'UTC', '${groupFormat}') ORDER BY date ASC`;
           
      const aggRes = await uptimeDb.query(aggQuery, [monitorIds]);
      
      const aggRows = aggRes.rows;
      if (aggRows.length > 0) {
        global_metrics.uptime_history = aggRows.map(r => parseFloat(r.uptime_pct));
        global_metrics.response_history = aggRows.map(r => parseFloat(r.avg_ms));
      }

      const overallAggQuery = useDailyMetrics
        ? `SELECT SUM(successful_checks) * 100.0 / NULLIF(SUM(total_checks), 0) as uptime_pct,
             SUM(total_response_time_ms) / NULLIF(SUM(total_checks), 0) as avg_ms
           FROM uptime_daily_metrics
           WHERE monitor_id = ANY($1) AND date >= (NOW() AT TIME ZONE 'UTC')::date - INTERVAL '${intervalStr}'`
        : `SELECT COUNT(*) FILTER (WHERE success OR suppressed_by_window_id IS NOT NULL) * 100.0 / NULLIF(COUNT(*), 0) as uptime_pct,
             AVG(response_time_ms) as avg_ms
           FROM uptime_checks_log
           WHERE monitor_id = ANY($1) AND checked_at >= NOW() - INTERVAL '${intervalStr}'`;
           
      const overallAggRes = await uptimeDb.query(overallAggQuery, [monitorIds]);

      if (overallAggRes.rows.length > 0 && overallAggRes.rows[0].uptime_pct !== null) {
        global_metrics.uptime_30d = parseFloat(overallAggRes.rows[0].uptime_pct);
        global_metrics.avg_response_ms = parseFloat(overallAggRes.rows[0].avg_ms);
      } else {
        global_metrics.uptime_30d = 100;
        global_metrics.avg_response_ms = 0;
      }

      // incidents in the window
      const incRes = await uptimeDb.query(
        `SELECT 
          TO_CHAR(started_at AT TIME ZONE 'UTC', '${groupFormat}') as date,
          COUNT(*) as count
         FROM uptime_incidents
         WHERE monitor_id = ANY($1) 
           AND started_at >= NOW() - INTERVAL '${intervalStr}'
         GROUP BY TO_CHAR(started_at AT TIME ZONE 'UTC', '${groupFormat}')
         ORDER BY date ASC`,
        [monitorIds]
      );

      global_metrics.incidents_30d = incRes.rows.reduce((sum, r) => sum + parseInt(r.count, 10), 0);
      global_metrics.incidents_history = incRes.rows.map(r => parseInt(r.count, 10));
    }

    res.set('Cache-Control', 'public, max-age=0');
    res.set('CDN-Cache-Control', 'public, s-maxage=30, stale-while-revalidate=59');
    res.json({
      status_page: page,
      monitors: monitors,
      global_metrics: global_metrics
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
