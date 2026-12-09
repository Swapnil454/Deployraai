import crypto from "crypto";
import { uptimeDb } from "./db.js";
import { requireUptimeAccess } from "./teamController.js";

const VALID_PROVIDERS = new Set([
  "slack",
  "slack_legacy",
  "telegram",
  "discord",
  "mattermost",
  "ms_teams",
  "google_chat",
  "webhook",
  "zapier",
  "pagerduty",
  "splunk",
  "pushover",
  "pushbullet",
  "ntfy",
]);

const VALID_KEY_TYPES = new Set(["main", "readonly", "monitor"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let schemaReadyPromise = null;
export async function ensureIntegrationsSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = uptimeDb
      .query(`
        CREATE TABLE IF NOT EXISTS uptime_integrations (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id TEXT NOT NULL,
          provider TEXT NOT NULL,
          name TEXT NOT NULL,
          config JSONB NOT NULL DEFAULT '{}'::jsonb,
          enabled BOOLEAN NOT NULL DEFAULT TRUE,
          notify_up_down BOOLEAN NOT NULL DEFAULT TRUE,
          notify_ssl BOOLEAN NOT NULL DEFAULT TRUE,
          last_tested_at TIMESTAMPTZ,
          last_status TEXT,
          last_error TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_uptime_integrations_user ON uptime_integrations (user_id);

        CREATE TABLE IF NOT EXISTS uptime_monitor_integrations (
          monitor_id UUID NOT NULL REFERENCES uptime_monitors(id) ON DELETE CASCADE,
          integration_id UUID NOT NULL REFERENCES uptime_integrations(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (monitor_id, integration_id)
        );

        CREATE INDEX IF NOT EXISTS idx_uptime_monitor_integrations_integration
          ON uptime_monitor_integrations (integration_id);

        CREATE TABLE IF NOT EXISTS uptime_incident_integration_logs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          incident_id UUID NOT NULL REFERENCES uptime_incidents(id) ON DELETE CASCADE,
          integration_id UUID NOT NULL REFERENCES uptime_integrations(id) ON DELETE CASCADE,
          event_type TEXT NOT NULL DEFAULT 'down',
          status_code INTEGER,
          success BOOLEAN NOT NULL DEFAULT TRUE,
          error_message TEXT,
          attempts INTEGER NOT NULL DEFAULT 1,
          sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (incident_id, integration_id, event_type)
        );

        ALTER TABLE uptime_incident_integration_logs
          ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 1;

        CREATE TABLE IF NOT EXISTS uptime_api_keys (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id TEXT NOT NULL,
          name TEXT NOT NULL,
          key_type TEXT NOT NULL CHECK (key_type IN ('main', 'readonly', 'monitor')),
          monitor_id UUID REFERENCES uptime_monitors(id) ON DELETE CASCADE,
          key_prefix TEXT NOT NULL,
          key_hash TEXT NOT NULL UNIQUE,
          last_used_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_uptime_api_keys_user ON uptime_api_keys (user_id);
      `)
      .catch((err) => {
        schemaReadyPromise = null;
        throw err;
      });
  }
  await schemaReadyPromise;
}

function isValidHttpUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function maskUrlOrToken(val) {
  const s = String(val || "").trim();
  if (!s) return "";
  if (s.startsWith("http://") || s.startsWith("https://")) {
    try {
      const u = new URL(s);
      const tail = s.length > 10 ? s.slice(-6) : "";
      return `${u.origin}/...${tail}`;
    } catch {
      return `***${s.slice(-4)}`;
    }
  }
  if (s.length <= 6) return "••••••";
  return `${s.slice(0, 3)}••••${s.slice(-4)}`;
}

function sanitizeIntegrationRow(row) {
  const cfg = row.config && typeof row.config === "object" ? row.config : {};
  let endpoint_preview = "";
  if (cfg.webhook_url) endpoint_preview = maskUrlOrToken(cfg.webhook_url);
  else if (cfg.chat_id) endpoint_preview = `Chat ${cfg.chat_id}`;
  else if (cfg.routing_key) endpoint_preview = `Routing ${maskUrlOrToken(cfg.routing_key)}`;
  else if (cfg.user_key) endpoint_preview = `User ${maskUrlOrToken(cfg.user_key)}`;
  else if (cfg.api_token) endpoint_preview = `Token ${maskUrlOrToken(cfg.api_token)}`;
  else if (cfg.topic) endpoint_preview = `${cfg.server_url || "https://ntfy.sh"}/${cfg.topic}`;

  return {
    id: row.id,
    provider: row.provider,
    name: row.name,
    enabled: row.enabled,
    notify_up_down: row.notify_up_down,
    notify_ssl: row.notify_ssl,
    endpoint_preview,
    has_secret: Boolean(cfg.secret || cfg.auth_token || cfg.bot_token || cfg.api_token || cfg.routing_key),
    last_tested_at: row.last_tested_at,
    last_status: row.last_status,
    last_error: row.last_error,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function validateAndBuildConfig(provider, rawConfig = {}) {
  const c = rawConfig && typeof rawConfig === "object" ? rawConfig : {};
  const str = (k) => (typeof c[k] === "string" ? c[k].trim() : "");

  switch (provider) {
    case "slack":
    case "slack_legacy":
    case "discord":
    case "mattermost":
    case "ms_teams":
    case "google_chat":
    case "zapier": {
      const webhookUrl = str("webhook_url");
      if (!isValidHttpUrl(webhookUrl)) {
        throw new Error("A valid http:// or https:// webhook URL is required.");
      }
      return { webhook_url: webhookUrl };
    }
    case "webhook": {
      const webhookUrl = str("webhook_url");
      if (!isValidHttpUrl(webhookUrl)) {
        throw new Error("A valid http:// or https:// webhook URL is required.");
      }
      const secret = str("secret");
      return {
        webhook_url: webhookUrl,
        ...(secret ? { secret } : {}),
      };
    }
    case "telegram": {
      const botToken = str("bot_token");
      const chatId = str("chat_id");
      if (!botToken || !chatId) {
        throw new Error("Telegram Bot Token and Chat ID are both required.");
      }
      return { bot_token: botToken, chat_id: chatId };
    }
    case "pagerduty": {
      const routingKey = str("routing_key");
      if (!routingKey) {
        throw new Error("PagerDuty Integration / Routing Key is required.");
      }
      return { routing_key: routingKey };
    }
    case "splunk": {
      const webhookUrl = str("webhook_url");
      if (!isValidHttpUrl(webhookUrl)) {
        throw new Error("A valid Splunk webhook or HEC URL is required.");
      }
      const authToken = str("auth_token");
      return {
        webhook_url: webhookUrl,
        ...(authToken ? { auth_token: authToken } : {}),
      };
    }
    case "pushover": {
      const apiToken = str("api_token");
      const userKey = str("user_key");
      if (!apiToken || !userKey) {
        throw new Error("Pushover API Token and User Key are both required.");
      }
      return { api_token: apiToken, user_key: userKey };
    }
    case "pushbullet": {
      const apiToken = str("api_token");
      if (!apiToken) {
        throw new Error("Pushbullet Access Token is required.");
      }
      return { api_token: apiToken };
    }
    case "ntfy": {
      const serverUrl = str("server_url") || "https://ntfy.sh";
      const topic = str("topic");
      if (!isValidHttpUrl(serverUrl) || !topic) {
        throw new Error("Valid ntfy server URL and topic name are required.");
      }
      return { server_url: serverUrl.replace(/\/+$/, ""), topic };
    }
    default:
      throw new Error("Unsupported integration provider.");
  }
}

export async function deliverIntegrationMessage(integration, payload) {
  const cfg = integration.config || {};
  const isResolved = payload.eventType === "resolved";
  const isTest = payload.eventType === "test";
  const statusTag = isTest ? "TEST" : isResolved ? "UP" : "DOWN";
  const headline = isTest
    ? `[Deployra Test] Integration "${integration.name}" connected successfully`
    : isResolved
      ? `[RESOLVED] ${payload.targetName} is back UP`
      : `[ALERT] ${payload.targetName} is DOWN`;
  const detailsText =
    payload.details ||
    (isTest
      ? "Test alert triggered from Deployra Uptime Cron Job Integrations."
      : isResolved
        ? "Service recovered and passed checks."
        : "Monitor check failed.");

  const colorHex = isResolved ? "#10b981" : isTest ? "#38bdf8" : "#ef4444";
  const colorInt = isResolved ? 0x10b981 : isTest ? 0x38bdf8 : 0xef4444;

  let targetUrl = "";
  let method = "POST";
  const headers = { "Content-Type": "application/json" };
  let bodyObj = {};

  switch (integration.provider) {
    case "discord": {
      targetUrl = cfg.webhook_url;
      bodyObj = {
        username: "Deployra Uptime",
        embeds: [
          {
            title: headline,
            description: detailsText,
            color: colorInt,
            fields: [
              { name: "Status", value: statusTag, inline: true },
              { name: "Target", value: String(payload.targetName || "Monitor"), inline: true },
              ...(payload.durationText ? [{ name: "Duration", value: payload.durationText, inline: true }] : []),
            ],
            timestamp: payload.timestamp,
          },
        ],
      };
      break;
    }
    case "slack":
    case "slack_legacy":
    case "mattermost": {
      targetUrl = cfg.webhook_url;
      bodyObj = {
        text: `*${headline}*\n${detailsText}`,
        attachments: [
          {
            color: colorHex,
            fields: [
              { title: "Target", value: String(payload.targetName || "Monitor"), short: true },
              { title: "Status", value: statusTag, short: true },
            ],
            ts: Math.floor(Date.now() / 1000),
          },
        ],
      };
      break;
    }
    case "ms_teams": {
      targetUrl = cfg.webhook_url;
      bodyObj = {
        "@type": "MessageCard",
        "@context": "http://schema.org/extensions",
        themeColor: colorHex.replace("#", ""),
        summary: headline,
        title: headline,
        sections: [
          {
            activityTitle: payload.targetName || "Deployra Monitor",
            text: detailsText,
            facts: [
              { name: "Status", value: statusTag },
              { name: "Timestamp", value: payload.timestamp },
            ],
          },
        ],
      };
      break;
    }
    case "google_chat": {
      targetUrl = cfg.webhook_url;
      bodyObj = {
        text: `*${headline}*\nTarget: ${payload.targetName}\nDetails: ${detailsText}`,
      };
      break;
    }
    case "telegram": {
      const esc = (s) =>
        String(s || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
      targetUrl = `https://api.telegram.org/bot${encodeURIComponent(cfg.bot_token)}/sendMessage`;
      bodyObj = {
        chat_id: cfg.chat_id,
        text: `<b>${esc(headline)}</b>\nTarget: <code>${esc(payload.targetName)}</code>\nDetails: ${esc(detailsText)}`,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      };
      break;
    }
    case "pagerduty": {
      targetUrl = "https://events.pagerduty.com/v2/enqueue";
      bodyObj = {
        routing_key: cfg.routing_key,
        event_action: isResolved ? "resolve" : "trigger",
        dedup_key: String(payload.incidentId || `test-${integration.id}`),
        payload: {
          summary: headline,
          severity: isTest ? "info" : "critical",
          source: "deployra-uptime",
          custom_details: {
            target: payload.targetName,
            details: detailsText,
            timestamp: payload.timestamp,
          },
        },
      };
      break;
    }
    case "pushover": {
      targetUrl = "https://api.pushover.net/1/messages.json";
      bodyObj = {
        token: cfg.api_token,
        user: cfg.user_key,
        title: headline,
        message: `${payload.targetName}: ${detailsText}`,
        priority: isResolved || isTest ? 0 : 1,
      };
      break;
    }
    case "pushbullet": {
      targetUrl = "https://api.pushbullet.com/v2/pushes";
      headers["Access-Token"] = cfg.api_token;
      bodyObj = {
        type: "note",
        title: headline,
        body: `${payload.targetName}\n${detailsText}`,
      };
      break;
    }
    case "ntfy": {
      targetUrl = `${cfg.server_url}/${encodeURIComponent(cfg.topic)}`;
      headers["Title"] = headline;
      headers["Priority"] = isResolved || isTest ? "default" : "urgent";
      headers["Content-Type"] = "text/plain";
      bodyObj = `${payload.targetName}\n${detailsText}`;
      break;
    }
    case "splunk":
    case "zapier":
    case "webhook":
    default: {
      targetUrl = cfg.webhook_url;
      if (integration.provider === "splunk" && cfg.auth_token) {
        headers["Authorization"] = `Splunk ${cfg.auth_token}`;
      }
      bodyObj = {
        event: isTest ? "test" : isResolved ? "monitor.up" : "monitor.down",
        status: statusTag,
        monitor_id: payload.monitorId || null,
        target: payload.targetName,
        incident_id: payload.incidentId || null,
        details: detailsText,
        timestamp: payload.timestamp,
      };
      if (cfg.secret) {
        const sig = crypto
          .createHmac("sha256", cfg.secret)
          .update(JSON.stringify(bodyObj))
          .digest("hex");
        headers["X-Deployra-Signature"] = `sha256=${sig}`;
      }
      break;
    }
  }

  const rawBody = typeof bodyObj === "string" ? bodyObj : JSON.stringify(bodyObj);
  const resp = await fetch(targetUrl, {
    method,
    headers,
    body: rawBody,
    signal: AbortSignal.timeout(15000),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`HTTP ${resp.status}: ${errText.slice(0, 180) || resp.statusText}`);
  }
  return resp.status;
}

/**
 * GET /api/uptime-cron/integrations
 */
export async function listIntegrations(req, res) {
  try {
    await ensureIntegrationsSchema();
    const ctx = await requireUptimeAccess(req, res, "viewer");
    if (!ctx) return;

    const [intRes, keysRes] = await Promise.all([
      uptimeDb.query(
        `SELECT * FROM uptime_integrations WHERE user_id = $1 ORDER BY created_at DESC`,
        [ctx.targetOwnerId]
      ),
      uptimeDb.query(
        `SELECT k.id, k.name, k.key_type, k.monitor_id, k.key_prefix, k.last_used_at, k.created_at,
                COALESCE(m.url, m.target_host, m.dns_hostname) AS monitor_target
         FROM uptime_api_keys k
         LEFT JOIN uptime_monitors m ON m.id = k.monitor_id
         WHERE k.user_id = $1
         ORDER BY k.created_at DESC`,
        [ctx.targetOwnerId]
      ),
    ]);

    res.json({
      workspace_role: ctx.role,
      workspace_team_name: ctx.teamName,
      is_owner: ctx.isOwner,
      integrations: intRes.rows.map(sanitizeIntegrationRow),
      api_keys: ctx.role === "owner" || ctx.role === "admin" ? keysRes.rows : [],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * POST /api/uptime-cron/integrations
 */
export async function createIntegration(req, res) {
  try {
    await ensureIntegrationsSchema();
    const ctx = await requireUptimeAccess(req, res, "admin");
    if (!ctx) return;

    const provider = String(req.body?.provider || "").toLowerCase();
    if (!VALID_PROVIDERS.has(provider)) {
      return res.status(400).json({ error: "Invalid integration provider." });
    }

    const name = String(req.body?.name || "").trim().slice(0, 80);
    if (!name) {
      return res.status(400).json({ error: "Friendly integration name is required." });
    }

    let config;
    try {
      config = validateAndBuildConfig(provider, req.body?.config);
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }

    const notifyUpDown = req.body?.notify_up_down !== undefined ? Boolean(req.body.notify_up_down) : true;
    const notifySsl = req.body?.notify_ssl !== undefined ? Boolean(req.body.notify_ssl) : true;

    const { rows } = await uptimeDb.query(
      `INSERT INTO uptime_integrations (user_id, provider, name, config, enabled, notify_up_down, notify_ssl)
       VALUES ($1, $2, $3, $4::jsonb, TRUE, $5, $6)
       RETURNING *`,
      [ctx.targetOwnerId, provider, name, JSON.stringify(config), notifyUpDown, notifySsl]
    );

    res.status(201).json({ integration: sanitizeIntegrationRow(rows[0]) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * PATCH /api/uptime-cron/integrations/:integrationId
 */
export async function updateIntegration(req, res) {
  try {
    await ensureIntegrationsSchema();
    const ctx = await requireUptimeAccess(req, res, "admin");
    if (!ctx) return;
    const { integrationId } = req.params;

    const existing = await uptimeDb.query(
      `SELECT * FROM uptime_integrations WHERE id = $1 AND user_id = $2`,
      [integrationId, ctx.targetOwnerId]
    );
    if (existing.rowCount === 0) {
      return res.status(404).json({ error: "Integration not found." });
    }
    const cur = existing.rows[0];

    const name = req.body?.name !== undefined ? String(req.body.name || "").trim().slice(0, 80) : cur.name;
    if (!name) return res.status(400).json({ error: "Integration name cannot be empty." });

    let nextConfig = cur.config;
    if (req.body?.config && typeof req.body.config === "object") {
      try {
        const mergedConfig = { ...(cur.config && typeof cur.config === "object" ? cur.config : {}) };
        for (const [k, v] of Object.entries(req.body.config)) {
          if (typeof v === "string" && v.trim() !== "") {
            mergedConfig[k] = v.trim();
          }
        }
        nextConfig = validateAndBuildConfig(cur.provider, mergedConfig);
      } catch (e) {
        return res.status(400).json({ error: e.message });
      }
    }

    const enabled = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : cur.enabled;
    const notifyUpDown = req.body?.notify_up_down !== undefined ? Boolean(req.body.notify_up_down) : cur.notify_up_down;
    const notifySsl = req.body?.notify_ssl !== undefined ? Boolean(req.body.notify_ssl) : cur.notify_ssl;

    const { rows } = await uptimeDb.query(
      `UPDATE uptime_integrations
       SET name = $3, config = $4::jsonb, enabled = $5, notify_up_down = $6, notify_ssl = $7, updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [integrationId, ctx.targetOwnerId, name, JSON.stringify(nextConfig), enabled, notifyUpDown, notifySsl]
    );

    res.json({ integration: sanitizeIntegrationRow(rows[0]) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * POST /api/uptime-cron/integrations/:integrationId/test
 */
export async function testIntegration(req, res) {
  try {
    await ensureIntegrationsSchema();
    const ctx = await requireUptimeAccess(req, res, "admin");
    if (!ctx) return;
    const { integrationId } = req.params;

    const { rows } = await uptimeDb.query(
      `SELECT * FROM uptime_integrations WHERE id = $1 AND user_id = $2`,
      [integrationId, ctx.targetOwnerId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Integration not found." });
    }
    const integration = rows[0];

    try {
      const statusCode = await deliverIntegrationMessage(integration, {
        eventType: "test",
        targetName: "https://example.com (Test)",
        details: "Verified test notification from Deployra Uptime Cron Job.",
        timestamp: new Date().toISOString(),
      });

      const { rows: updated } = await uptimeDb.query(
        `UPDATE uptime_integrations
         SET last_tested_at = NOW(), last_status = 'ok', last_error = NULL, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [integration.id]
      );
      return res.json({
        success: true,
        status_code: statusCode,
        integration: sanitizeIntegrationRow(updated[0]),
      });
    } catch (sendErr) {
      const { rows: updated } = await uptimeDb.query(
        `UPDATE uptime_integrations
         SET last_tested_at = NOW(), last_status = 'error', last_error = $2, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [integration.id, sendErr.message.slice(0, 300)]
      );
      return res.status(400).json({
        error: sendErr.message,
        integration: sanitizeIntegrationRow(updated[0]),
      });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * DELETE /api/uptime-cron/integrations/:integrationId
 */
export async function deleteIntegration(req, res) {
  try {
    await ensureIntegrationsSchema();
    const ctx = await requireUptimeAccess(req, res, "admin");
    if (!ctx) return;
    const { integrationId } = req.params;

    const result = await uptimeDb.query(
      `DELETE FROM uptime_integrations WHERE id = $1 AND user_id = $2`,
      [integrationId, ctx.targetOwnerId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Integration not found." });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * POST /api/uptime-cron/api-keys
 */
export async function createUptimeApiKey(req, res) {
  try {
    await ensureIntegrationsSchema();
    const ctx = await requireUptimeAccess(req, res, "admin");
    if (!ctx) return;

    const name = String(req.body?.name || "").trim().slice(0, 80);
    const keyType = String(req.body?.key_type || "readonly").toLowerCase();
    const monitorId = req.body?.monitor_id ? String(req.body.monitor_id).trim() : null;

    if (!name) return res.status(400).json({ error: "API key name is required." });
    if (!VALID_KEY_TYPES.has(keyType)) {
      return res.status(400).json({ error: "Invalid key_type. Must be main, readonly, or monitor." });
    }
    if (keyType === "monitor") {
      if (!monitorId || !UUID_RE.test(monitorId)) {
        return res.status(400).json({ error: "Please select a valid monitor for a monitor-specific key." });
      }
      const mRes = await uptimeDb.query(
        `SELECT id FROM uptime_monitors WHERE id = $1 AND user_id = $2`,
        [monitorId, ctx.targetOwnerId]
      );
      if (mRes.rowCount === 0) {
        return res.status(404).json({ error: "Selected monitor not found in this workspace." });
      }
    }

    const rawSecret = `dpr_up_${crypto.randomBytes(24).toString("hex")}`;
    const keyPrefix = `${rawSecret.slice(0, 14)}...`;
    const keyHash = crypto.createHash("sha256").update(rawSecret).digest("hex");

    const { rows } = await uptimeDb.query(
      `INSERT INTO uptime_api_keys (user_id, name, key_type, monitor_id, key_prefix, key_hash)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, key_type, monitor_id, key_prefix, last_used_at, created_at`,
      [ctx.targetOwnerId, name, keyType, keyType === "monitor" ? monitorId : null, keyPrefix, keyHash]
    );

    res.status(201).json({
      api_key: rows[0],
      plaintext_key: rawSecret,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * DELETE /api/uptime-cron/api-keys/:keyId
 */
export async function deleteUptimeApiKey(req, res) {
  try {
    await ensureIntegrationsSchema();
    const ctx = await requireUptimeAccess(req, res, "admin");
    if (!ctx) return;

    const result = await uptimeDb.query(
      `DELETE FROM uptime_api_keys WHERE id = $1 AND user_id = $2`,
      [req.params.keyId, ctx.targetOwnerId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "API key not found." });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * External API Key Authenticator & Read Endpoints (/api/uptime-cron/external/*)
 */
async function authenticateExternalApiKey(req) {
  await ensureIntegrationsSchema();
  const authHeader = String(req.headers.authorization || "");
  const headerKey = String(req.headers["x-api-key"] || "");
  const rawToken =
    headerKey.trim() ||
    (authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "");
  if (!rawToken) return null;

  const keyHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const { rows } = await uptimeDb.query(
    `SELECT * FROM uptime_api_keys WHERE key_hash = $1 LIMIT 1`,
    [keyHash]
  );
  if (rows.length === 0) return null;

  await uptimeDb.query(`UPDATE uptime_api_keys SET last_used_at = NOW() WHERE id = $1`, [rows[0].id]);
  return rows[0];
}

export async function externalGetMonitors(req, res) {
  try {
    const apiKey = await authenticateExternalApiKey(req);
    if (!apiKey) return res.status(401).json({ error: "Invalid or missing API key." });

    const params = [apiKey.user_id];
    let filterSql = "";
    if (apiKey.key_type === "monitor" && apiKey.monitor_id) {
      params.push(apiKey.monitor_id);
      filterSql = "AND m.id = $2";
    }

    const { rows } = await uptimeDb.query(
      `SELECT m.id, m.monitor_type, COALESCE(m.url, m.target_host, m.dns_hostname) AS target,
              COALESCE(hs.status, m.status) AS status,
              m.interval_seconds, m.is_paused, m.last_checked_at
       FROM uptime_monitors m
       LEFT JOIN uptime_heartbeat_state hs ON hs.id = m.id AND m.monitor_type = 'heartbeat'
       WHERE m.user_id = $1 ${filterSql}
       ORDER BY m.created_at DESC`,
      params
    );

    res.json({ monitors: rows, key_type: apiKey.key_type });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Sync monitor -> attached integration IDs
 */
export async function syncMonitorIntegrations(monitorId, ownerUserId, integrationIds) {
  await ensureIntegrationsSchema();
  await uptimeDb.query(`DELETE FROM uptime_monitor_integrations WHERE monitor_id = $1`, [monitorId]);
  const cleanIds = Array.isArray(integrationIds)
    ? [...new Set(integrationIds.filter((id) => typeof id === "string" && UUID_RE.test(id)))]
    : [];
  if (cleanIds.length === 0) return [];

  const { rows: owned } = await uptimeDb.query(
    `SELECT id FROM uptime_integrations WHERE user_id = $1 AND id = ANY($2::uuid[])`,
    [ownerUserId, cleanIds]
  );
  const validIds = owned.map((r) => r.id);
  for (const intId of validIds) {
    await uptimeDb.query(
      `INSERT INTO uptime_monitor_integrations (monitor_id, integration_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [monitorId, intId]
    );
  }
  return validIds;
}

/**
 * Dispatch DOWN / RESOLVED alerts to all enabled integrations attached to a monitor.
 * Guaranteed at-most-once per (incident_id, integration_id, event_type).
 */
export async function dispatchIncidentIntegrationAlerts({ monitor, incidentId, eventType, result }) {
  if (!incidentId || !monitor?.id) return;
  const normalizedEvent = eventType === "resolved" ? "resolved" : "down";
  try {
    await ensureIntegrationsSchema();
    const { rows: integrations } = await uptimeDb.query(
      `SELECT i.*
       FROM uptime_monitor_integrations mi
       JOIN uptime_integrations i ON i.id = mi.integration_id
       WHERE mi.monitor_id = $1
         AND i.enabled = TRUE
         AND i.notify_up_down = TRUE
         AND NOT EXISTS (
           SELECT 1 FROM uptime_incident_integration_logs l
           WHERE l.incident_id = $2
             AND l.integration_id = i.id
             AND l.event_type = $3
             AND (l.success = TRUE OR l.attempts >= 5 OR l.sent_at > NOW() - INTERVAL '30 seconds')
         )`,
      [monitor.id, incidentId, normalizedEvent]
    );
    if (integrations.length === 0) return;

    const targetName = monitor.url || monitor.target_host || monitor.dns_hostname || monitor.id;
    const details = result?.errorMessage || (normalizedEvent === "resolved" ? "Monitor recovered." : "Check failed.");

    for (const integration of integrations) {
      let statusCode = null;
      let success = true;
      let errorMessage = null;
      try {
        statusCode = await deliverIntegrationMessage(integration, {
          eventType: normalizedEvent,
          monitorId: monitor.id,
          incidentId,
          targetName,
          details,
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        success = false;
        errorMessage = err.message.slice(0, 300);
        console.error(`[IntegrationAlert:${integration.provider}] Dispatch failed:`, errorMessage);
      }

      await uptimeDb.query(
        `INSERT INTO uptime_incident_integration_logs (incident_id, integration_id, event_type, status_code, success, error_message, attempts)
         VALUES ($1, $2, $3, $4, $5, $6, 1)
         ON CONFLICT (incident_id, integration_id, event_type) DO UPDATE SET
           status_code = EXCLUDED.status_code,
           success = EXCLUDED.success,
           error_message = EXCLUDED.error_message,
           sent_at = NOW(),
           attempts = uptime_incident_integration_logs.attempts + 1`,
        [incidentId, integration.id, normalizedEvent, statusCode, success, errorMessage]
      );

      await uptimeDb.query(
        `UPDATE uptime_integrations
         SET last_status = $2, last_error = $3, updated_at = NOW()
         WHERE id = $1`,
        [integration.id, success ? "ok" : "error", errorMessage]
      );
    }
  } catch (err) {
    console.error("[IntegrationAlert] Dispatch error:", err.message);
  }
}

let integrationSweepRunning = false;
export async function dispatchPendingIntegrationAlerts() {
  if (integrationSweepRunning) return;
  integrationSweepRunning = true;
  try {
    await ensureIntegrationsSchema();
    const { rows } = await uptimeDb.query(`
      SELECT DISTINCT ON (i.id, CASE WHEN i.resolved_at IS NULL THEN 'down' ELSE 'resolved' END)
        i.id AS incident_id,
        i.resolved_at,
        i.first_error_message,
        i.cause,
        m.id AS monitor_id,
        m.url,
        m.target_host,
        m.dns_hostname
      FROM uptime_incidents i
      JOIN uptime_monitors m ON m.id = i.monitor_id
      JOIN uptime_monitor_integrations mi ON mi.monitor_id = m.id
      JOIN uptime_integrations ui ON ui.id = mi.integration_id AND ui.enabled = TRUE AND ui.notify_up_down = TRUE
      WHERE (
        i.resolved_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM uptime_incident_integration_logs l
          WHERE l.incident_id = i.id
            AND l.integration_id = ui.id
            AND l.event_type = 'down'
            AND (l.success = TRUE OR l.attempts >= 5 OR l.sent_at > NOW() - INTERVAL '30 seconds')
        )
      ) OR (
        i.resolved_at IS NOT NULL
        AND i.resolved_at >= NOW() - INTERVAL '10 minutes'
        AND EXISTS (
          SELECT 1 FROM uptime_incident_integration_logs l
          WHERE l.incident_id = i.id
            AND l.integration_id = ui.id
            AND l.event_type = 'down'
            AND l.success = TRUE
        )
        AND NOT EXISTS (
          SELECT 1 FROM uptime_incident_integration_logs l
          WHERE l.incident_id = i.id
            AND l.integration_id = ui.id
            AND l.event_type = 'resolved'
            AND (l.success = TRUE OR l.attempts >= 5 OR l.sent_at > NOW() - INTERVAL '30 seconds')
        )
      )
      ORDER BY i.id, CASE WHEN i.resolved_at IS NULL THEN 'down' ELSE 'resolved' END, i.started_at DESC
      LIMIT 50
    `);

    for (const row of rows) {
      await dispatchIncidentIntegrationAlerts({
        monitor: {
          id: row.monitor_id,
          url: row.url,
          target_host: row.target_host,
          dns_hostname: row.dns_hostname,
        },
        incidentId: row.incident_id,
        eventType: row.resolved_at ? "resolved" : "down",
        result: { errorMessage: row.first_error_message || row.cause },
      });
    }
  } catch (err) {
    console.error("[IntegrationAlert] Sweep error:", err.message);
  } finally {
    integrationSweepRunning = false;
  }
}
