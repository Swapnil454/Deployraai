import crypto from "crypto";
import dns from "node:dns/promises";
import { uptimeDb } from "./db.js";
import { requireUptimeAccess } from "./teamController.js";
import { isForbiddenIP, isValidTargetHost, validateMonitorPayload } from "./validation.js";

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

function isPrivateOrReservedIp(rawIp) {
  const ip = String(rawIp || "").replace(/^\[|\]$/g, "").toLowerCase();
  if (!ip) return true;
  if (isForbiddenIP(ip)) return true;
  if (ip === "0.0.0.0" || ip.startsWith("0.") || ip.startsWith("100.64.")) return true;
  if (ip === "::" || ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80:")) return true;
  if (ip.startsWith("::ffff:")) {
    const mapped = ip.slice(7);
    if (isForbiddenIP(mapped) || mapped.startsWith("0.")) return true;
  }
  return false;
}

function isValidHttpUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) return false;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    if (process.env.ALLOW_LOCAL_WEBHOOKS === "1") return true;
    const host = u.hostname.replace(/^\[|\]$/g, "");
    if (!isValidTargetHost(host) || isPrivateOrReservedIp(host)) return false;
    return true;
  } catch {
    return false;
  }
}

async function assertSafeOutboundUrl(rawUrl) {
  if (!isValidHttpUrl(rawUrl)) {
    throw new Error("Blocked outbound webhook URL: internal or invalid destination.");
  }
  if (process.env.ALLOW_LOCAL_WEBHOOKS === "1") return;
  const { hostname } = new URL(rawUrl);
  const cleanHost = hostname.replace(/^\[|\]$/g, "");
  try {
    const records = await dns.lookup(cleanHost, { all: true });
    if (records.some((r) => isPrivateOrReservedIp(r.address))) {
      throw new Error("Blocked outbound webhook URL: resolved to private or internal IP.");
    }
  } catch (err) {
    if (err.message.startsWith("Blocked outbound webhook URL:")) throw err;
    throw new Error(`Webhook host resolution failed: ${err.message}`);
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
      const isTeamsWorkflow = /logic\.azure\.com|powerplatform\.com/i.test(targetUrl);
      if (isTeamsWorkflow) {
        bodyObj = {
          type: "message",
          attachments: [
            {
              contentType: "application/vnd.microsoft.card.adaptive",
              contentUrl: null,
              content: {
                $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
                type: "AdaptiveCard",
                version: "1.4",
                body: [
                  {
                    type: "TextBlock",
                    text: headline,
                    weight: "Bolder",
                    size: "Medium",
                    color: isResolved ? "Good" : isTest ? "Accent" : "Attention",
                    wrap: true,
                  },
                  {
                    type: "TextBlock",
                    text: detailsText,
                    wrap: true,
                  },
                  {
                    type: "FactSet",
                    facts: [
                      { title: "Target", value: String(payload.targetName || "Deployra Monitor") },
                      { title: "Status", value: statusTag },
                      { title: "Timestamp", value: String(payload.timestamp || "") },
                    ],
                  },
                ],
              },
            },
          ],
        };
      } else {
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
      }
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
      const safeTitle = headline.replace(/[\r\n]+/g, " ").replace(/[^\x20-\x7E]/g, "").trim() || "Deployra Alert";
      headers["Title"] = safeTitle;
      headers["Priority"] = isResolved || isTest ? "default" : "urgent";
      headers["Tags"] = isResolved ? "white_check_mark" : isTest ? "bell" : "rotating_light";
      headers["Content-Type"] = "text/plain; charset=utf-8";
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

  await assertSafeOutboundUrl(targetUrl);
  const rawBody = typeof bodyObj === "string" ? bodyObj : JSON.stringify(bodyObj);
  const resp = await fetch(targetUrl, {
    method,
    headers,
    body: rawBody,
    redirect: "error",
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

async function ensureExternalDefaultGroupId(userId) {
  const { rows } = await uptimeDb.query(
    `INSERT INTO uptime_groups (user_id, name)
     VALUES ($1, 'Monitors (default)')
     ON CONFLICT (user_id, name) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [userId]
  );
  return rows[0]?.id || null;
}

async function queryExternalMonitors(apiKey, statusFilter = null) {
  const params = [apiKey.user_id];
  let filterSql = "";
  if (apiKey.key_type === "monitor" && apiKey.monitor_id) {
    params.push(apiKey.monitor_id);
    filterSql += ` AND m.id = $${params.length}`;
  }
  if (statusFilter && ["up", "down", "paused", "pending"].includes(String(statusFilter).toLowerCase())) {
    params.push(String(statusFilter).toLowerCase());
    filterSql += ` AND COALESCE(hs.status, m.status) = $${params.length}`;
  }
  const { rows } = await uptimeDb.query(
    `SELECT m.id, m.monitor_type, COALESCE(m.url, m.target_host, m.dns_hostname) AS target,
            COALESCE(hs.status, m.status) AS status,
            m.interval_seconds, m.is_paused, m.last_checked_at, m.created_at
     FROM uptime_monitors m
     LEFT JOIN uptime_heartbeat_state hs ON hs.id = m.id AND m.monitor_type = 'heartbeat'
     WHERE m.user_id = $1 ${filterSql}
     ORDER BY m.created_at DESC`,
    params
  );
  return rows;
}

async function queryExternalMonitorDetail(apiKey, monitorId) {
  if (!UUID_RE.test(String(monitorId || ""))) {
    const err = new Error("Invalid monitor ID.");
    err.status = 400;
    throw err;
  }
  if (apiKey.key_type === "monitor" && apiKey.monitor_id && apiKey.monitor_id !== monitorId) {
    const err = new Error("This API key is restricted to a different monitor.");
    err.status = 403;
    throw err;
  }
  const { rows } = await uptimeDb.query(
    `SELECT m.id, m.monitor_type, COALESCE(m.url, m.target_host, m.dns_hostname) AS target,
            COALESCE(hs.status, m.status) AS status,
            m.interval_seconds, m.timeout_seconds, m.is_paused, m.last_checked_at, m.created_at
     FROM uptime_monitors m
     LEFT JOIN uptime_heartbeat_state hs ON hs.id = m.id AND m.monitor_type = 'heartbeat'
     WHERE m.id = $1 AND m.user_id = $2`,
    [monitorId, apiKey.user_id]
  );
  if (rows.length === 0) {
    const err = new Error("Monitor not found.");
    err.status = 404;
    throw err;
  }
  const [checksRes, incRes] = await Promise.all([
    uptimeDb.query(
      `SELECT checked_at, success, status_code, response_time_ms, error_message
       FROM uptime_checks_log
       WHERE monitor_id = $1
       ORDER BY checked_at DESC
       LIMIT 20`,
      [monitorId]
    ),
    uptimeDb.query(
      `SELECT id, cause, first_error_message, started_at, resolved_at
       FROM uptime_incidents
       WHERE monitor_id = $1
       ORDER BY started_at DESC
       LIMIT 10`,
      [monitorId]
    ),
  ]);
  return {
    monitor: rows[0],
    recent_checks: checksRes.rows,
    recent_incidents: incRes.rows,
  };
}

async function queryExternalIncidents(apiKey, statusFilter = "all") {
  const params = [apiKey.user_id];
  let whereSql = "WHERE m.user_id = $1";
  if (apiKey.key_type === "monitor" && apiKey.monitor_id) {
    params.push(apiKey.monitor_id);
    whereSql += ` AND m.id = $${params.length}`;
  }
  if (statusFilter === "open") whereSql += " AND i.resolved_at IS NULL";
  else if (statusFilter === "resolved") whereSql += " AND i.resolved_at IS NOT NULL";

  const { rows } = await uptimeDb.query(
    `SELECT i.id, i.monitor_id, COALESCE(m.url, m.target_host, m.dns_hostname) AS target,
            i.cause, i.first_error_message, i.started_at, i.resolved_at
     FROM uptime_incidents i
     JOIN uptime_monitors m ON m.id = i.monitor_id
     ${whereSql}
     ORDER BY i.started_at DESC
     LIMIT 50`,
    params
  );
  return rows;
}

async function insertExternalMonitor(apiKey, body) {
  if (apiKey.key_type !== "main") {
    const err = new Error("Write access requires a Main API key.");
    err.status = 403;
    throw err;
  }
  const monitor = validateMonitorPayload(body || {});
  const defaultGroupId = await ensureExternalDefaultGroupId(apiKey.user_id);
  monitor.group_id ||= defaultGroupId;

  const { rows } = await uptimeDb.query(
    `INSERT INTO uptime_monitors (
      user_id, url, group_id, tags,
      interval_seconds, timeout_seconds, ip_version, follow_redirects,
      up_status_codes, auth_type, auth_username, auth_password, auth_bearer_token,
      http_method, request_body, send_as_json,
      request_headers, meta_fields,
      ssl_check_enabled, ssl_error_check_enabled, ssl_expiry_reminder_enabled,
      domain_expiry_reminder_enabled, slow_response_alert_enabled, slow_response_threshold_ms,
      monitor_type, keyword, keyword_condition, case_sensitive,
      target_host, target_port, connect_timeout, packet_count, packet_timeout,
      grace_period_seconds, heartbeat_token,
      dns_hostname, dns_record_type, dns_expected_values,
      dns_match_mode, dns_resolver_mode, dns_custom_resolver_ip,
      api_assertions, api_assertion_logic, api_response_size_limit_kb,
      udp_probe_type, udp_dns_query_name, udp_snmp_oid, udp_snmp_community,
      udp_raw_payload, udp_expect_any_response, udp_raw_expected_response, udp_response_timeout_ms,
      managed_by
    ) VALUES (
      $1,  $2,  $3,  $4,
      $5,  $6,  $7,  $8,
      $9,  $10, $11, $12, $13,
      $14, $15, $16,
      $17::jsonb, $18::jsonb,
      $19, $20, $21,
      $22, $23, $24,
      $25, $26, $27, $28,
      $29, $30, $31, $32, $33,
      $34, $35,
      $36, $37, $38::jsonb,
      $39, $40, $41,
      $42::jsonb, $43, $44,
      $45, $46, $47, $48,
      $49, $50, $51, $52,
      $53
    ) RETURNING id, monitor_type, COALESCE(url, target_host, dns_hostname) AS target, status, interval_seconds, is_paused, created_at`,
    [
      apiKey.user_id, monitor.url, monitor.group_id, monitor.tags,
      monitor.interval_seconds, monitor.timeout_seconds, monitor.ip_version, monitor.follow_redirects,
      monitor.up_status_codes, monitor.auth_type, monitor.auth_username, monitor.auth_password, monitor.auth_bearer_token,
      monitor.http_method, monitor.request_body, monitor.send_as_json,
      JSON.stringify(monitor.request_headers), JSON.stringify(monitor.meta_fields),
      monitor.ssl_check_enabled, monitor.ssl_error_check_enabled, monitor.ssl_expiry_reminder_enabled,
      monitor.domain_expiry_reminder_enabled, monitor.slow_response_alert_enabled, monitor.slow_response_threshold_ms,
      monitor.monitor_type, monitor.keyword, monitor.keyword_condition, monitor.case_sensitive,
      monitor.target_host, monitor.target_port, monitor.connect_timeout, monitor.packet_count, monitor.packet_timeout,
      monitor.grace_period_seconds, monitor.heartbeat_token,
      monitor.dns_hostname, monitor.dns_record_type, JSON.stringify(monitor.dns_expected_values),
      monitor.dns_match_mode, monitor.dns_resolver_mode, monitor.dns_custom_resolver_ip,
      JSON.stringify(monitor.api_assertions), monitor.api_assertion_logic, monitor.api_response_size_limit_kb,
      monitor.udp_probe_type, monitor.udp_dns_query_name, monitor.udp_snmp_oid, monitor.udp_snmp_community,
      monitor.udp_raw_payload, monitor.udp_expect_any_response, monitor.udp_raw_expected_response, monitor.udp_response_timeout_ms,
      monitor.managed_by || "engine",
    ]
  );
  return rows[0];
}

async function setExternalMonitorPaused(apiKey, monitorId, paused) {
  if (apiKey.key_type !== "main") {
    const err = new Error("Write access requires a Main API key.");
    err.status = 403;
    throw err;
  }
  if (!UUID_RE.test(String(monitorId || ""))) {
    const err = new Error("Invalid monitor ID.");
    err.status = 400;
    throw err;
  }
  const isPaused = Boolean(paused);
  const { rows } = await uptimeDb.query(
    `UPDATE uptime_monitors
     SET is_paused = $3,
         status = CASE WHEN $3 THEN 'paused' ELSE 'pending' END,
         next_expected_at = CASE WHEN $3 THEN next_expected_at ELSE NOW() + make_interval(secs => interval_seconds + COALESCE(grace_period_seconds, 0)) END,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING id, monitor_type, COALESCE(url, target_host, dns_hostname) AS target, status, is_paused`,
    [monitorId, apiKey.user_id, isPaused]
  );
  if (rows.length === 0) {
    const err = new Error("Monitor not found.");
    err.status = 404;
    throw err;
  }
  if (rows[0].monitor_type === "heartbeat") {
    await uptimeDb.query(
      `UPDATE uptime_heartbeat_state
       SET is_paused = $2, status = CASE WHEN $2 THEN 'paused' ELSE 'pending' END
       WHERE id = $1`,
      [monitorId, isPaused]
    );
  }
  return rows[0];
}

export async function externalGetMonitors(req, res) {
  try {
    const apiKey = await authenticateExternalApiKey(req);
    if (!apiKey) return res.status(401).json({ error: "Invalid or missing API key." });
    const monitors = await queryExternalMonitors(apiKey, req.query?.status || null);
    res.json({ monitors, key_type: apiKey.key_type });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

export async function externalGetMonitorDetail(req, res) {
  try {
    const apiKey = await authenticateExternalApiKey(req);
    if (!apiKey) return res.status(401).json({ error: "Invalid or missing API key." });
    const data = await queryExternalMonitorDetail(apiKey, req.params.monitorId);
    res.json({ ...data, key_type: apiKey.key_type });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

export async function externalGetIncidents(req, res) {
  try {
    const apiKey = await authenticateExternalApiKey(req);
    if (!apiKey) return res.status(401).json({ error: "Invalid or missing API key." });
    const incidents = await queryExternalIncidents(apiKey, String(req.query?.status || "all"));
    res.json({ incidents, key_type: apiKey.key_type });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

export async function externalCreateMonitor(req, res) {
  try {
    const apiKey = await authenticateExternalApiKey(req);
    if (!apiKey) return res.status(401).json({ error: "Invalid or missing API key." });
    const monitor = await insertExternalMonitor(apiKey, req.body);
    res.status(201).json({ monitor });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
}

export async function externalPauseMonitor(req, res) {
  try {
    const apiKey = await authenticateExternalApiKey(req);
    if (!apiKey) return res.status(401).json({ error: "Invalid or missing API key." });
    const monitor = await setExternalMonitorPaused(apiKey, req.params.monitorId, req.body?.paused);
    res.json({ monitor });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}

export async function externalDeleteMonitor(req, res) {
  try {
    const apiKey = await authenticateExternalApiKey(req);
    if (!apiKey) return res.status(401).json({ error: "Invalid or missing API key." });
    if (apiKey.key_type !== "main") {
      return res.status(403).json({ error: "Write access requires a Main API key." });
    }
    if (!UUID_RE.test(String(req.params.monitorId || ""))) {
      return res.status(400).json({ error: "Invalid monitor ID." });
    }
    const { deleteMonitorsAndClearData } = await import("./service.js");
    const deletedIds = await deleteMonitorsAndClearData(apiKey.user_id, [req.params.monitorId]);
    if (deletedIds.length === 0) return res.status(404).json({ error: "Monitor not found." });
    res.json({ success: true, deleted_count: deletedIds.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

function getMcpToolsForKeyType(keyType) {
  const tools = [
    {
      name: "list_monitors",
      description: "List uptime monitors in the workspace (or the single monitor for monitor-scoped keys).",
      inputSchema: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["up", "down", "paused", "pending"], description: "Optional status filter" },
        },
      },
    },
    {
      name: "get_monitor_details",
      description: "Get status, recent check logs, and recent incidents for a monitor.",
      inputSchema: {
        type: "object",
        required: ["monitor_id"],
        properties: {
          monitor_id: { type: "string", description: "UUID of the monitor" },
        },
      },
    },
    {
      name: "list_incidents",
      description: "List recent downtime incidents across accessible monitors.",
      inputSchema: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["all", "open", "resolved"], description: "Filter by incident status" },
        },
      },
    },
  ];
  if (keyType === "main") {
    tools.push(
      {
        name: "create_monitor",
        description: "Create a new HTTP/keyword/port/ping/DNS uptime monitor (Main API key required).",
        inputSchema: {
          type: "object",
          required: ["url"],
          properties: {
            url: { type: "string", description: "Target HTTP/HTTPS URL to monitor" },
            monitor_type: { type: "string", description: "http, keyword, port, ping, dns, api, or udp" },
            interval_seconds: { type: "number", description: "Check frequency in seconds (default 60)" },
          },
        },
      },
      {
        name: "pause_monitor",
        description: "Pause or resume a monitor (Main API key required).",
        inputSchema: {
          type: "object",
          required: ["monitor_id", "paused"],
          properties: {
            monitor_id: { type: "string", description: "UUID of the monitor" },
            paused: { type: "boolean", description: "true to pause, false to resume" },
          },
        },
      }
    );
  }
  return tools;
}

export async function externalMcpInfo(req, res) {
  try {
    const apiKey = await authenticateExternalApiKey(req);
    if (!apiKey) return res.status(401).json({ error: "Invalid or missing API key." });
    res.json({
      serverInfo: { name: "deployra-uptime-mcp", version: "1.0.0" },
      protocolVersion: "2024-11-05",
      transport: "streamable-http",
      key_type: apiKey.key_type,
      tools: getMcpToolsForKeyType(apiKey.key_type).map((t) => t.name),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function externalMcpHandler(req, res) {
  const rpcId = req.body?.id ?? null;
  try {
    const apiKey = await authenticateExternalApiKey(req);
    if (!apiKey) {
      return res.status(401).json({
        jsonrpc: "2.0",
        id: rpcId,
        error: { code: -32001, message: "Invalid or missing API key." },
      });
    }

    const { method, params } = req.body || {};
    if (!method || typeof method !== "string") {
      return res.status(400).json({
        jsonrpc: "2.0",
        id: rpcId,
        error: { code: -32600, message: "Invalid JSON-RPC request: missing method." },
      });
    }

    if (method === "notifications/initialized") {
      return res.status(202).end();
    }
    if (method === "ping") {
      return res.json({ jsonrpc: "2.0", id: rpcId, result: {} });
    }
    if (method === "initialize") {
      return res.json({
        jsonrpc: "2.0",
        id: rpcId,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "deployra-uptime-mcp", version: "1.0.0" },
        },
      });
    }
    if (method === "tools/list") {
      return res.json({
        jsonrpc: "2.0",
        id: rpcId,
        result: { tools: getMcpToolsForKeyType(apiKey.key_type) },
      });
    }
    if (method === "tools/call") {
      const toolName = String(params?.name || "");
      const args = params?.arguments && typeof params.arguments === "object" ? params.arguments : {};
      let toolResult;
      try {
        if (toolName === "list_monitors") {
          toolResult = { monitors: await queryExternalMonitors(apiKey, args.status || null) };
        } else if (toolName === "get_monitor_details") {
          toolResult = await queryExternalMonitorDetail(apiKey, args.monitor_id || apiKey.monitor_id);
        } else if (toolName === "list_incidents") {
          toolResult = { incidents: await queryExternalIncidents(apiKey, String(args.status || "all")) };
        } else if (toolName === "create_monitor") {
          toolResult = { monitor: await insertExternalMonitor(apiKey, args) };
        } else if (toolName === "pause_monitor") {
          toolResult = { monitor: await setExternalMonitorPaused(apiKey, args.monitor_id, args.paused) };
        } else {
          return res.json({
            jsonrpc: "2.0",
            id: rpcId,
            error: { code: -32601, message: `Unknown tool: ${toolName}` },
          });
        }
        return res.json({
          jsonrpc: "2.0",
          id: rpcId,
          result: {
            content: [{ type: "text", text: JSON.stringify(toolResult, null, 2) }],
          },
        });
      } catch (toolErr) {
        return res.json({
          jsonrpc: "2.0",
          id: rpcId,
          result: {
            isError: true,
            content: [{ type: "text", text: toolErr.message || "Tool execution failed" }],
          },
        });
      }
    }

    return res.status(404).json({
      jsonrpc: "2.0",
      id: rpcId,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  } catch (err) {
    return res.status(500).json({
      jsonrpc: "2.0",
      id: rpcId,
      error: { code: -32603, message: err.message },
    });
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
