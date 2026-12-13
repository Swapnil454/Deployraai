import crypto from "crypto";
import net from "net";
import dns from "dns/promises";
import Project from "../models/Project.js";
import Deployment from "../models/Deployment.js";
import DomainSetup from "../models/DomainSetup.js";
import Monitor from "../models/Monitor.js";
import ConnectedAccount from "../models/ConnectedAccount.js";
import User from "../models/User.js";
import { FirewallConfig, FirewallAuditLog } from "../models/FirewallConfig.js";
import { BoundedCache } from "../utils/BoundedCache.js";
import { decryptSecret } from "../utils/encryption.js";
import {
  analyzeFirewallRepository,
  executeFirewallSetupPr,
  sanitizeAnalysisForClient,
  verifyFirewallDeployment,
} from "../services/observability/firewallAnalyzer.service.js";
import {
  getVercelToken,
  updateVercelAttackMode,
  updateVercelFirewallConfig,
} from "../services/providers/vercel.service.js";

const policyCache = new BoundedCache(2000);
const integrityCache = new BoundedCache(200);
const POLICY_INVALID_SENTINEL = Object.freeze({ notFound: true });

const ALLOWED_ACTIONS = new Set(["allow", "deny", "challenge", "log", "rate_limit"]);
const ALLOWED_FIELDS = new Set(["path", "ip", "country", "user_agent", "method", "query"]);
const ALLOWED_OPERATORS = new Set(["eq", "neq", "contains", "starts_with"]);
const ALLOWED_BOT_MODES = new Set(["off", "log", "challenge", "block"]);
const ALLOWED_AI_BOT_MODES = new Set(["allow", "log", "block"]);

const CATASTROPHIC_CIDRS = new Set(["0.0.0.0/0", "::/0", "0.0.0.0", "::", "*"]);

const MAX_CUSTOM_RULES = 100;
const MAX_IP_ENTRIES = 500;
const MAX_HTML_SCAN_BYTES = 512 * 1024; // 512 KB cap protects Node heap during integrity scans

const PRIVATE_IP_PATTERNS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
  /^0\./,
  /^::1$/,
  /^fc00:/i,
  /^fd/i,
  /^fe80:/i,
];

function isPrivateOrLoopbackHost(hostname) {
  if (!hostname) return true;
  const lower = String(hostname).toLowerCase().trim();
  if (lower === "localhost" || lower.endsWith(".local") || lower.endsWith(".internal")) {
    return true;
  }
  const ipType = net.isIP(lower);
  if (ipType === 4 || ipType === 6) {
    return PRIVATE_IP_PATTERNS.some((re) => re.test(lower));
  }
  return false;
}

async function assertTargetHostSafe(parsedUrl) {
  if (!parsedUrl || (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:")) {
    throw new Error("Invalid URL protocol");
  }
  if (isPrivateOrLoopbackHost(parsedUrl.hostname)) {
    throw new Error(`Scanning private or loopback host (${parsedUrl.hostname}) is forbidden`);
  }
  const [v4, v6] = await Promise.all([
    dns.resolve4(parsedUrl.hostname).catch(() => []),
    dns.resolve6(parsedUrl.hostname).catch(() => []),
  ]);
  const addrs = [...v4, ...v6];
  if (addrs.length === 0) {
    throw new Error(`Hostname ${parsedUrl.hostname} did not resolve`);
  }
  if (addrs.some((addr) => PRIVATE_IP_PATTERNS.some((re) => re.test(addr)))) {
    throw new Error(`DNS resolved ${parsedUrl.hostname} to a restricted IP`);
  }
}

function invalidateProjectPolicyCache(projectDocOrId) {
  if (!projectDocOrId) return;
  if (typeof projectDocOrId === "string") {
    policyCache.delete(projectDocOrId);
    return;
  }
  if (projectDocOrId._id) policyCache.delete(String(projectDocOrId._id));
  if (projectDocOrId.slug) policyCache.delete(projectDocOrId.slug);
  if (projectDocOrId.analytics?.rumWriteKey) policyCache.delete(projectDocOrId.analytics.rumWriteKey);
}

function buildPublicPolicyPayload(configDoc) {
  return {
    firewallEnabled: configDoc?.firewallEnabled !== false,
    attackModeEnabled: Boolean(configDoc?.attackModeEnabled),
    systemMitigationsEnabled: configDoc?.systemMitigationsEnabled !== false,
    aiBotsMode: ALLOWED_AI_BOT_MODES.has(configDoc?.aiBotsMode) ? configDoc.aiBotsMode : "allow",
    botProtectionMode: ALLOWED_BOT_MODES.has(configDoc?.botProtectionMode)
      ? configDoc.botProtectionMode
      : "off",
    rules: Array.isArray(configDoc?.rules)
      ? configDoc.rules.map((r) => ({
          id: r.id,
          name: r.name,
          enabled: r.enabled !== false,
          priority: Number(r.priority || 100),
          action: r.action,
          conditionField: r.conditionField,
          operator: r.operator || "starts_with",
          value: r.value,
          rateLimitMax: Number(r.rateLimitMax || 60),
          rateLimitWindowSec: Number(r.rateLimitWindowSec || 60),
        }))
      : [],
    ipBlocks: Array.isArray(configDoc?.ipBlocks)
      ? configDoc.ipBlocks.map((ip) => ({
          id: ip.id,
          ipOrCidr: ip.ipOrCidr,
          action: ip.action === "bypass" ? "bypass" : "deny",
          notes: ip.notes || "",
        }))
      : [],
    updatedAt: configDoc?.updatedAt ? new Date(configDoc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

async function resolveProjectByIdentifier(rawId) {
  const clean = String(rawId || "").trim();
  if (!clean || !/^[a-zA-Z0-9_.:-]{6,128}$/.test(clean)) return null;
  const orClauses = [{ slug: clean }, { "analytics.rumWriteKey": clean }];
  if (/^[0-9a-fA-F]{24}$/.test(clean)) {
    orClauses.unshift({ _id: clean });
  }
  return Project.findOne({ $or: orClauses })
    .select("_id userId repoOwner repoName repoFullName slug defaultBranch selectedBranch analytics configuration")
    .lean()
    .catch(() => null);
}

async function ensureFirewallConfig(projectId, userId) {
  let doc = await FirewallConfig.findOne({ projectId });
  if (!doc) {
    doc = await FirewallConfig.create({
      projectId,
      userId,
      firewallEnabled: true,
      attackModeEnabled: false,
      systemMitigationsEnabled: true,
      botProtectionMode: "off",
      rules: [],
      ipBlocks: [],
    });
  }
  return doc;
}

async function recordAuditLog({ projectId, userId, actor, actionType, summary, details }) {
  try {
    return await FirewallAuditLog.create({
      projectId,
      userId,
      actor: actor || "workspace-user",
      actionType,
      summary,
      details,
    });
  } catch (err) {
    console.warn("[Firewall] Failed to write audit log:", err?.message);
    return null;
  }
}

async function syncFirewallToVercelBestEffort(userId, projectDoc, configDoc, mode = "full") {
  const vercelProjectId = projectDoc?.configuration?.vercelProjectId;
  if (!vercelProjectId) {
    return { synced: false, skipped: true, reason: "No Vercel project linked" };
  }

  let token = null;
  try {
    token = await getVercelToken(userId);
  } catch {
    token = null;
  }
  if (!token) {
    return { synced: false, skipped: true, reason: "Vercel account not connected" };
  }

  try {
    if (mode === "attack_mode" || mode === "full") {
      await updateVercelAttackMode(token, vercelProjectId, Boolean(configDoc.attackModeEnabled));
    }
    if (mode === "config" || mode === "full") {
      const ips = (configDoc.ipBlocks || []).slice(0, 100).map((entry) => ({
        ip: entry.ipOrCidr,
        action: entry.action === "bypass" ? "bypass" : "deny",
        notes: entry.notes || "",
      }));
      await updateVercelFirewallConfig(token, vercelProjectId, {
        firewallEnabled: Boolean(configDoc.firewallEnabled),
        ips,
      });
    }
    const syncState = { synced: true, lastSyncedAt: new Date(), error: null };
    await FirewallConfig.updateOne({ _id: configDoc._id }, { $set: { vercelSync: syncState } });
    return syncState;
  } catch (err) {
    const errMsg = err?.message || "Vercel firewall sync unavailable on current plan";
    const syncState = { synced: false, lastSyncedAt: new Date(), error: errMsg.slice(0, 240) };
    await FirewallConfig.updateOne({ _id: configDoc._id }, { $set: { vercelSync: syncState } }).catch(() => {});
    return syncState;
  }
}

function normalizeHttpsUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function dedupePublicOrigins(rawCandidates, preservePath = false) {
  const unique = [];
  const seen = new Set();
  for (const urlStr of rawCandidates) {
    if (!urlStr) continue;
    try {
      const parsed = new URL(urlStr);
      if (isPrivateOrLoopbackHost(parsed.hostname)) continue;
      const target = preservePath ? `${parsed.origin}${parsed.pathname === "/" ? "" : parsed.pathname}` : parsed.origin;
      if (!seen.has(target)) {
        seen.add(target);
        unique.push(target);
      }
    } catch {
      // Ignore malformed URLs
    }
  }
  return unique;
}

async function resolveProjectBackendUrls(projectId) {
  const [monitors, domains, backendDeployments] = await Promise.all([
    Monitor.find({ projectId, type: "backend" }).select("url healthPath").lean(),
    DomainSetup.find({
      projectId,
      status: { $in: ["active", "partially_active", "pending_dns", "verifying"] },
    })
      .sort({ isPrimary: -1, updatedAt: -1 })
      .limit(5)
      .lean(),
    Deployment.find({
      projectId,
      type: { $in: ["backend", "full"] },
      status: { $in: ["success", "completed"] },
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const candidates = [];
  for (const m of monitors) {
    const base = normalizeHttpsUrl(m.url);
    if (base) {
      candidates.push(base);
      if (m.healthPath && m.healthPath !== "/") {
        const cleanPath = m.healthPath.startsWith("/") ? m.healthPath : `/${m.healthPath}`;
        candidates.push(`${base.replace(/\/+$/, "")}${cleanPath}`);
      }
    }
  }
  for (const dep of backendDeployments) {
    candidates.push(
      normalizeHttpsUrl(dep.finalSummary?.backendUrl),
      normalizeHttpsUrl(dep.finalSummary?.providerBackendUrl),
      normalizeHttpsUrl(dep.healthCheck?.backend?.url),
      normalizeHttpsUrl(dep.domainSnapshot?.backendPrimaryDomain),
      normalizeHttpsUrl(dep.deploymentUrl),
      normalizeHttpsUrl(dep.providerUrl)
    );
  }
  for (const d of domains) {
    if (d.backendDomain) candidates.push(normalizeHttpsUrl(d.backendDomain));
  }
  return dedupePublicOrigins(candidates, true);
}

async function resolveProjectLiveUrls(projectId, { includeBackend = false } = {}) {
  const [domains, deployments, backendUrls] = await Promise.all([
    DomainSetup.find({
      projectId,
      status: { $in: ["active", "partially_active", "pending_dns", "verifying"] },
    })
      .sort({ isPrimary: -1, updatedAt: -1 })
      .limit(5)
      .lean(),
    Deployment.find({
      projectId,
      type: { $in: ["frontend", "full"] },
      status: { $in: ["success", "completed"] },
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    includeBackend ? resolveProjectBackendUrls(projectId) : Promise.resolve([]),
  ]);

  const frontendCandidates = [];
  for (const d of domains) {
    if (d.frontendDomain) frontendCandidates.push(normalizeHttpsUrl(d.frontendDomain));
    if (d.wwwDomain) frontendCandidates.push(normalizeHttpsUrl(d.wwwDomain));
    if (d.rootDomain) frontendCandidates.push(normalizeHttpsUrl(d.rootDomain));
  }
  for (const dep of deployments) {
    frontendCandidates.push(
      normalizeHttpsUrl(dep.finalSummary?.frontendUrl),
      normalizeHttpsUrl(dep.finalSummary?.providerFrontendUrl),
      normalizeHttpsUrl(dep.deploymentUrl),
      normalizeHttpsUrl(dep.previewUrl),
      normalizeHttpsUrl(dep.providerUrl)
    );
  }

  const frontendUrls = dedupePublicOrigins(frontendCandidates, false);
  if (!includeBackend) return frontendUrls;
  return { backendUrls, frontendUrls };
}

// ---------------------------------------------------------------------------
// 1. Public Edge/Middleware Policy Endpoint (cached in BoundedCache)
// ---------------------------------------------------------------------------
export const getPublicFirewallPolicy = async (req, res) => {
  try {
    const projectId = String(req.params.projectId || "").trim();
    if (!projectId || !/^[a-zA-Z0-9_.:-]{6,128}$/.test(projectId)) {
      return res.status(400).json({ error: "Invalid projectId" });
    }

    const cached = policyCache.get(projectId);
    if (cached) {
      if (cached === POLICY_INVALID_SENTINEL) {
        return res.status(404).json({ error: "Project not found" });
      }
      res.set("Cache-Control", "public, max-age=15, s-maxage=30, stale-while-revalidate=30");
      return res.json(cached);
    }

    const project = await resolveProjectByIdentifier(projectId);
    if (!project) {
      policyCache.set(projectId, POLICY_INVALID_SENTINEL, 15_000);
      return res.status(404).json({ error: "Project not found" });
    }

    const configDoc = await FirewallConfig.findOne({ projectId: project._id }).lean();
    const payload = buildPublicPolicyPayload(configDoc);
    policyCache.set(projectId, payload, 30_000);
    policyCache.set(String(project._id), payload, 30_000);

    res.set("Cache-Control", "public, max-age=15, s-maxage=30, stale-while-revalidate=30");
    return res.json(payload);
  } catch (err) {
    console.error("[Firewall] getPublicFirewallPolicy failed:", err?.message);
    return res.status(500).json({ error: "Failed to load firewall policy" });
  }
};

// ---------------------------------------------------------------------------
// 2. Dashboard Config + Audit Log + Capabilities
// ---------------------------------------------------------------------------
export const getFirewallOverviewConfig = async (req, res) => {
  try {
    const projectId = String(req.params.projectId || "").trim();
    const forceRefresh = req.query.refresh === "1";
    const project = await Project.findById(projectId)
      .select("_id userId repoOwner repoName repoFullName selectedBranch defaultBranch slug analytics configuration")
      .lean();
    if (!project) return res.status(404).json({ error: "Project not found" });

    const [configDoc, auditLogs, liveUrls, githubToken] = await Promise.all([
      ensureFirewallConfig(project._id, req.user.userId),
      FirewallAuditLog.find({ projectId: project._id })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      resolveProjectLiveUrls(project._id),
      getGithubTokenForUser(req.user.userId).catch(() => null),
    ]);

    // Live repo presence sync: detects manual SDK removal or fresh setup automatically
    if (githubToken && (project.repoOwner || project.repoFullName)) {
      try {
        const analysis = await analyzeFirewallRepository(project, githubToken, { force: forceRefresh });
        const repoPresent = Boolean(analysis?.alreadyConfigured);
        const currVerified = Boolean(configDoc.sdkVerification?.verified);

        if (!repoPresent && currVerified) {
          configDoc.sdkVerification = {
            verified: false,
            lastVerifiedAt: new Date(),
            lastCommitSha: analysis?.baseSha || null,
            filePath: analysis?.targets?.targetFilePath || null,
            reason: "Firewall integration code was removed from repository",
          };
          await configDoc.save();
        } else if (repoPresent && (!currVerified || forceRefresh)) {
          // If code is present, check if live telemetry OR runtime confirms active enforcement
          let analyticsUrl = process.env.ANALYTICS_API_URL || "http://localhost:4318";
          if (analyticsUrl.includes(process.env.RENDER_EXTERNAL_URL || "deployraai.onrender.com")) {
            analyticsUrl = "http://localhost:4318";
          }
          const cookieName = process.env.COOKIE_NAME || "deployai_token";
          const cookieToken = req.cookies?.[cookieName];
          const authHeader = cookieToken ? `Bearer ${cookieToken}` : req.headers.authorization || "";
          const bundleRes = await fetch(
            `${analyticsUrl.replace(/\/+$/, "")}/firewall/bundle?projectId=${encodeURIComponent(
              project._id.toString()
            )}&window=24h&action=all${forceRefresh ? "&refresh=1" : ""}`,
            { signal: AbortSignal.timeout(3000), headers: authHeader ? { Authorization: authHeader } : {} }
          ).catch(() => null);

          let telemetryLive = false;
          if (bundleRes?.ok) {
            const bData = await bundleRes.json().catch(() => null);
            const t = bData?.totalsByAction || {};
            const total =
              Number(t.allow || 0) + Number(t.deny || 0) + Number(t.challenge || 0) + Number(t.log || 0) + Number(t.rate_limit || 0);
            telemetryLive = bData?.source === "firewall_events" && total > 0;
          }

          if (telemetryLive) {
            configDoc.sdkVerification = {
              verified: true,
              lastVerifiedAt: new Date(),
              lastCommitSha: analysis?.baseSha || null,
              filePath: analysis?.targets?.targetFilePath || null,
              reason: "Verified in repository and live ClickHouse telemetry",
            };
            await configDoc.save();
          } else if (forceRefresh && currVerified && !telemetryLive) {
            const urlGroups = await resolveProjectLiveUrls(project._id, { includeBackend: true });
            const ver = await verifyFirewallDeployment({
              project,
              githubToken,
              liveUrls: urlGroups,
              assertSafeHost: assertTargetHostSafe,
              analyticsApiUrl: analyticsUrl,
              authHeader,
            });
            if (ver.overallStatus !== "verified") {
              configDoc.sdkVerification = {
                verified: false,
                lastVerifiedAt: new Date(),
                lastCommitSha: analysis?.baseSha || null,
                filePath: analysis?.targets?.targetFilePath || null,
                reason: ver.summary,
              };
              await configDoc.save();
            }
          }
        }
      } catch {
        // Non-fatal fallback: keep persisted sdkVerification state cleanly
      }
    }

    return res.json({
      config: configDoc.toObject ? configDoc.toObject() : configDoc,
      auditLogs,
      capabilities: {
        hasVercel: Boolean(project.configuration?.vercelProjectId),
        vercelProjectId: project.configuration?.vercelProjectId || null,
        frontendPlatform: project.configuration?.frontendPlatform || null,
        backendPlatform: project.configuration?.backendPlatform || null,
        trackingId: project.analytics?.trackingId || null,
        rumWriteKey: project.analytics?.rumWriteKey || null,
        liveUrl: liveUrls[0] || null,
        liveUrls,
      },
    });
  } catch (err) {
    console.error("[Firewall] getFirewallOverviewConfig failed:", err?.message);
    return res.status(500).json({ error: "Failed to load firewall configuration" });
  }
};

// ---------------------------------------------------------------------------
// 3. Settings Update (Attack Mode, System Mitigations, Bot Protection)
// ---------------------------------------------------------------------------
export const updateFirewallSettings = async (req, res) => {
  try {
    const projectId = String(req.params.projectId || "").trim();
    const project = await Project.findById(projectId)
      .select("_id userId slug analytics configuration")
      .lean();
    if (!project) return res.status(404).json({ error: "Project not found" });

    const configDoc = await ensureFirewallConfig(project._id, req.user.userId);
    const updates = {};
    const changedFields = [];

    if (typeof req.body?.firewallEnabled === "boolean" && req.body.firewallEnabled !== configDoc.firewallEnabled) {
      updates.firewallEnabled = req.body.firewallEnabled;
      changedFields.push(`Firewall ${req.body.firewallEnabled ? "enabled" : "disabled"}`);
    }
    if (typeof req.body?.attackModeEnabled === "boolean" && req.body.attackModeEnabled !== configDoc.attackModeEnabled) {
      updates.attackModeEnabled = req.body.attackModeEnabled;
      changedFields.push(`Attack Challenge Mode ${req.body.attackModeEnabled ? "enabled" : "disabled"}`);
    }
    if (
      typeof req.body?.systemMitigationsEnabled === "boolean" &&
      req.body.systemMitigationsEnabled !== configDoc.systemMitigationsEnabled
    ) {
      updates.systemMitigationsEnabled = req.body.systemMitigationsEnabled;
      changedFields.push(`System Mitigations ${req.body.systemMitigationsEnabled ? "enabled" : "paused"}`);
    }
    if (typeof req.body?.aiBotsMode === "string") {
      if (!ALLOWED_AI_BOT_MODES.has(req.body.aiBotsMode)) {
        return res.status(400).json({ error: "Invalid aiBotsMode" });
      }
      if (req.body.aiBotsMode !== configDoc.aiBotsMode) {
        updates.aiBotsMode = req.body.aiBotsMode;
        changedFields.push(`AI Crawlers set to ${req.body.aiBotsMode}`);
      }
    }
    if (typeof req.body?.botProtectionMode === "string") {
      if (!ALLOWED_BOT_MODES.has(req.body.botProtectionMode)) {
        return res.status(400).json({ error: "Invalid botProtectionMode" });
      }
      if (req.body.botProtectionMode !== configDoc.botProtectionMode) {
        updates.botProtectionMode = req.body.botProtectionMode;
        changedFields.push(`Bot Protection set to ${req.body.botProtectionMode}`);
      }
    }

    if (Object.keys(updates).length > 0) {
      Object.assign(configDoc, updates);
      await configDoc.save();
    }

    invalidateProjectPolicyCache(project);

    const summary = changedFields.length > 0 ? changedFields.join(" · ") : "Firewall settings saved";
    const [auditLog, vercelSync] = await Promise.all([
      recordAuditLog({
        projectId: project._id,
        userId: req.user.userId,
        actor: req.user.email || req.user.username || "workspace-user",
        actionType: typeof updates.attackModeEnabled === "boolean" ? "attack_mode_updated" : "settings_updated",
        summary,
        details: updates,
      }),
      syncFirewallToVercelBestEffort(
        req.user.userId,
        project,
        configDoc,
        typeof updates.attackModeEnabled === "boolean" ? "attack_mode" : "config"
      ),
    ]);

    const freshConfig = await FirewallConfig.findById(configDoc._id).lean();
    return res.json({ config: freshConfig, auditLog, vercelSync });
  } catch (err) {
    console.error("[Firewall] updateFirewallSettings failed:", err?.message);
    return res.status(500).json({ error: "Failed to update firewall settings" });
  }
};

// ---------------------------------------------------------------------------
// 4. Custom WAF Rules CRUD
// ---------------------------------------------------------------------------
export const createFirewallRule = async (req, res) => {
  try {
    const projectId = String(req.params.projectId || "").trim();
    const project = await Project.findById(projectId).select("_id slug analytics configuration").lean();
    if (!project) return res.status(404).json({ error: "Project not found" });

    const { name, action, conditionField, operator, value, priority, rateLimitMax, rateLimitWindowSec, confirmDestructive } =
      req.body || {};

    const cleanName = String(name || "").trim().slice(0, 80);
    const cleanValue = String(value || "").trim();
    if (!cleanName || !cleanValue || cleanValue.length > 256) {
      return res.status(400).json({ error: "Rule name and condition value (1..256 chars) are required" });
    }
    if (!ALLOWED_ACTIONS.has(action)) {
      return res.status(400).json({ error: "Invalid rule action" });
    }
    if (!ALLOWED_FIELDS.has(conditionField)) {
      return res.status(400).json({ error: "Invalid rule conditionField" });
    }
    const cleanOperator = ALLOWED_OPERATORS.has(operator) ? operator : "starts_with";

    // Destruction Prevention Guardrails: prevent self-DoS / total site lockout by mistake
    const isDestructiveAction = action === "deny" || action === "challenge" || (action === "rate_limit" && Number(rateLimitMax) < 5);
    if (
      isDestructiveAction &&
      conditionField === "path" &&
      (cleanValue === "/" || cleanValue === "/*" || cleanValue === "/api" || cleanValue === "/api/") &&
      (cleanOperator === "starts_with" || cleanOperator === "contains") &&
      confirmDestructive !== true
    ) {
      return res.status(400).json({
        error: `Anti-lockout guard: ${action.toUpperCase()} rule with path ${cleanOperator} "${cleanValue}" would match all routes. Use Simulation (Log) first or explicitly confirm this rule.`,
        requiresConfirm: true,
      });
    }
    if (
      isDestructiveAction &&
      conditionField === "ip" &&
      CATASTROPHIC_CIDRS.has(cleanValue)
    ) {
      return res.status(400).json({
        error: `Anti-lockout guard: Blocking "${cleanValue}" is blocked because it drops 100% of incoming traffic.`,
      });
    }

    const configDoc = await ensureFirewallConfig(project._id, req.user.userId);
    if ((configDoc.rules || []).length >= MAX_CUSTOM_RULES) {
      return res.status(400).json({ error: `Maximum ${MAX_CUSTOM_RULES} custom firewall rules per project` });
    }

    const newRule = {
      id: `rule_${crypto.randomBytes(6).toString("hex")}`,
      name: cleanName,
      enabled: true,
      priority: Math.max(1, Math.min(1000, Math.round(Number(priority) || 100))),
      action,
      conditionField,
      operator: cleanOperator,
      value: cleanValue,
      rateLimitMax: Math.max(1, Math.min(10000, Math.round(Number(rateLimitMax) || 60))),
      rateLimitWindowSec: Math.max(1, Math.min(3600, Math.round(Number(rateLimitWindowSec) || 60))),
    };

    configDoc.rules.push(newRule);
    await configDoc.save();
    invalidateProjectPolicyCache(project);

    const auditLog = await recordAuditLog({
      projectId: project._id,
      userId: req.user.userId,
      actor: req.user.email || req.user.username || "workspace-user",
      actionType: "rule_created",
      summary: `Created ${newRule.action.toUpperCase()} rule "${newRule.name}" (${newRule.conditionField} ${newRule.operator} ${newRule.value})`,
      details: newRule,
    });

    return res.status(201).json({ config: configDoc.toObject(), rule: newRule, auditLog });
  } catch (err) {
    console.error("[Firewall] createFirewallRule failed:", err?.message);
    return res.status(500).json({ error: "Failed to create firewall rule" });
  }
};

export const toggleFirewallRule = async (req, res) => {
  try {
    const projectId = String(req.params.projectId || "").trim();
    const ruleId = String(req.params.ruleId || "").trim();
    const project = await Project.findById(projectId).select("_id slug analytics").lean();
    if (!project) return res.status(404).json({ error: "Project not found" });

    const configDoc = await ensureFirewallConfig(project._id, req.user.userId);
    const rule = (configDoc.rules || []).find((r) => r.id === ruleId);
    if (!rule) return res.status(404).json({ error: "Rule not found" });

    rule.enabled = typeof req.body?.enabled === "boolean" ? req.body.enabled : !rule.enabled;
    await configDoc.save();
    invalidateProjectPolicyCache(project);

    const auditLog = await recordAuditLog({
      projectId: project._id,
      userId: req.user.userId,
      actor: req.user.email || req.user.username || "workspace-user",
      actionType: "rule_toggled",
      summary: `${rule.enabled ? "Enabled" : "Paused"} rule "${rule.name}"`,
      details: { ruleId, enabled: rule.enabled },
    });

    return res.json({ config: configDoc.toObject(), rule, auditLog });
  } catch (err) {
    console.error("[Firewall] toggleFirewallRule failed:", err?.message);
    return res.status(500).json({ error: "Failed to toggle firewall rule" });
  }
};

export const deleteFirewallRule = async (req, res) => {
  try {
    const projectId = String(req.params.projectId || "").trim();
    const ruleId = String(req.params.ruleId || "").trim();
    const project = await Project.findById(projectId).select("_id slug analytics").lean();
    if (!project) return res.status(404).json({ error: "Project not found" });

    const configDoc = await ensureFirewallConfig(project._id, req.user.userId);
    const existing = (configDoc.rules || []).find((r) => r.id === ruleId);
    if (!existing) return res.status(404).json({ error: "Rule not found" });

    configDoc.rules = configDoc.rules.filter((r) => r.id !== ruleId);
    await configDoc.save();
    invalidateProjectPolicyCache(project);

    const auditLog = await recordAuditLog({
      projectId: project._id,
      userId: req.user.userId,
      actor: req.user.email || req.user.username || "workspace-user",
      actionType: "rule_deleted",
      summary: `Deleted rule "${existing.name}"`,
      details: { ruleId, name: existing.name },
    });

    return res.json({ config: configDoc.toObject(), auditLog });
  } catch (err) {
    console.error("[Firewall] deleteFirewallRule failed:", err?.message);
    return res.status(500).json({ error: "Failed to delete firewall rule" });
  }
};

// ---------------------------------------------------------------------------
// 5. Persistent IP Actions (Block / Bypass)
// ---------------------------------------------------------------------------
export const addIpBlock = async (req, res) => {
  try {
    const projectId = String(req.params.projectId || "").trim();
    const project = await Project.findById(projectId).select("_id slug analytics configuration").lean();
    if (!project) return res.status(404).json({ error: "Project not found" });

    const ipOrCidr = String(req.body?.ipOrCidr || "").trim();
    const action = req.body?.action === "bypass" ? "bypass" : "deny";
    const notes = String(req.body?.notes || "").trim().slice(0, 140);

    if (!/^[0-9a-fA-F.:\/]{3,64}$/.test(ipOrCidr)) {
      return res.status(400).json({ error: "Valid IPv4, IPv6, or CIDR address is required" });
    }
    if (action === "deny" && CATASTROPHIC_CIDRS.has(ipOrCidr)) {
      return res.status(400).json({
        error: `Anti-lockout guard: Blocking ${ipOrCidr} would block all incoming internet traffic and lock out your users.`,
      });
    }

    const configDoc = await ensureFirewallConfig(project._id, req.user.userId);
    if ((configDoc.ipBlocks || []).length >= MAX_IP_ENTRIES) {
      return res.status(400).json({ error: `Maximum ${MAX_IP_ENTRIES} IP entries per project` });
    }
    if (configDoc.ipBlocks.some((e) => e.ipOrCidr === ipOrCidr)) {
      return res.status(409).json({ error: "IP or CIDR is already configured" });
    }

    const entry = {
      id: `ip_${crypto.randomBytes(6).toString("hex")}`,
      ipOrCidr,
      action,
      notes,
      createdAt: new Date(),
    };
    configDoc.ipBlocks.push(entry);
    await configDoc.save();
    invalidateProjectPolicyCache(project);

    const [auditLog, vercelSync] = await Promise.all([
      recordAuditLog({
        projectId: project._id,
        userId: req.user.userId,
        actor: req.user.email || req.user.username || "workspace-user",
        actionType: "ip_added",
        summary: `Added IP ${action.toUpperCase()} for ${ipOrCidr}${notes ? ` (${notes})` : ""}`,
        details: entry,
      }),
      syncFirewallToVercelBestEffort(req.user.userId, project, configDoc, "config"),
    ]);

    const freshConfig = await FirewallConfig.findById(configDoc._id).lean();
    return res.status(201).json({ config: freshConfig, entry, auditLog, vercelSync });
  } catch (err) {
    console.error("[Firewall] addIpBlock failed:", err?.message);
    return res.status(500).json({ error: "Failed to add IP rule" });
  }
};

export const removeIpBlock = async (req, res) => {
  try {
    const projectId = String(req.params.projectId || "").trim();
    const ipId = String(req.params.ipId || "").trim();
    const project = await Project.findById(projectId).select("_id slug analytics configuration").lean();
    if (!project) return res.status(404).json({ error: "Project not found" });

    const configDoc = await ensureFirewallConfig(project._id, req.user.userId);
    const existing = (configDoc.ipBlocks || []).find((e) => e.id === ipId);
    if (!existing) return res.status(404).json({ error: "IP rule not found" });

    configDoc.ipBlocks = configDoc.ipBlocks.filter((e) => e.id !== ipId);
    await configDoc.save();
    invalidateProjectPolicyCache(project);

    const [auditLog, vercelSync] = await Promise.all([
      recordAuditLog({
        projectId: project._id,
        userId: req.user.userId,
        actor: req.user.email || req.user.username || "workspace-user",
        actionType: "ip_removed",
        summary: `Removed persistent ${existing.action} for ${existing.ipOrCidr}`,
        details: { ipId, ipOrCidr: existing.ipOrCidr },
      }),
      syncFirewallToVercelBestEffort(req.user.userId, project, configDoc, "config"),
    ]);

    const freshConfig = await FirewallConfig.findById(configDoc._id).lean();
    return res.json({ config: freshConfig, auditLog, vercelSync });
  } catch (err) {
    console.error("[Firewall] removeIpBlock failed:", err?.message);
    return res.status(500).json({ error: "Failed to remove IP rule" });
  }
};

// ---------------------------------------------------------------------------
// 6. Lightweight Live Page Integrity Scanner (bounded 512 KB HTML read, SSRF-locked)
// ---------------------------------------------------------------------------
function inspectScriptsFromHtml(html, baseOrigin) {
  const scripts = [];
  const scriptRegex = /<script\b([^>]*)>/gi;
  let match;
  let count = 0;

  while ((match = scriptRegex.exec(html)) !== null && count < 120) {
    count++;
    const attrs = match[1] || "";
    const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    const integrityMatch = attrs.match(/\bintegrity\s*=\s*["']([^"']+)["']/i);
    const crossOriginMatch = attrs.match(/\bcrossorigin(?:\s*=\s*["']([^"']*)["'])?/i);
    const typeMatch = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i);

    if (!srcMatch) {
      scripts.push({
        kind: "inline",
        src: "(inline script)",
        origin: baseOrigin,
        hasSri: false,
        crossOrigin: null,
        type: typeMatch?.[1] || "text/javascript",
      });
      continue;
    }

    const rawSrc = srcMatch[1].trim();
    let originType = "first-party";
    let originHost = new URL(baseOrigin).hostname;
    try {
      const resolved = new URL(rawSrc, baseOrigin);
      originHost = resolved.hostname;
      if (resolved.origin !== baseOrigin) {
        originType = "third-party";
      }
    } catch {
      originType = "relative";
    }

    scripts.push({
      kind: originType,
      src: rawSrc.slice(0, 260),
      origin: originHost,
      hasSri: Boolean(integrityMatch?.[1]),
      crossOrigin: crossOriginMatch ? crossOriginMatch[1] || "anonymous" : null,
      type: typeMatch?.[1] || "text/javascript",
    });
  }
  return scripts;
}

export const scanPageIntegrity = async (req, res) => {
  try {
    const projectId = String(req.params.projectId || "").trim();
    const force = req.query.force === "1";
    const liveUrls = await resolveProjectLiveUrls(projectId);
    if (liveUrls.length === 0) {
      return res.json({
        scanned: false,
        reason: "No deployed public frontend URL found for this project yet.",
        targetUrl: null,
        headers: {},
        scripts: [],
        score: null,
      });
    }

    const requested = typeof req.query.url === "string" ? req.query.url.trim() : "";
    let targetUrl = liveUrls[0];
    if (requested) {
      try {
        const parsedReq = new URL(requested);
        if (liveUrls.includes(parsedReq.origin)) {
          targetUrl = parsedReq.origin;
        }
      } catch {
        // Fallback to primary liveUrls[0]
      }
    }

    const cacheKey = `${projectId}:${targetUrl}`;
    if (!force) {
      const cached = integrityCache.get(cacheKey);
      if (cached) return res.json(cached);
    }

    const parsedTarget = new URL(targetUrl);
    await assertTargetHostSafe(parsedTarget);

    const response = await fetch(targetUrl, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: {
        "User-Agent": "DeployraPageIntegrityScanner/1.0",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    const headerObj = {
      contentSecurityPolicy: response.headers.get("content-security-policy") || null,
      contentSecurityPolicyReportOnly: response.headers.get("content-security-policy-report-only") || null,
      strictTransportSecurity: response.headers.get("strict-transport-security") || null,
      xFrameOptions: response.headers.get("x-frame-options") || null,
      xContentTypeOptions: response.headers.get("x-content-type-options") || null,
      referrerPolicy: response.headers.get("referrer-policy") || null,
      permissionsPolicy: response.headers.get("permissions-policy") || null,
    };

    let html = "";
    if (response.body) {
      const reader = response.body.getReader();
      const chunks = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const remaining = MAX_HTML_SCAN_BYTES - totalBytes;
        if (remaining <= 0) {
          await reader.cancel().catch(() => {});
          break;
        }
        if (value.byteLength > remaining) {
          chunks.push(value.subarray(0, remaining));
          totalBytes += remaining;
          await reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
        totalBytes += value.byteLength;
      }
      html = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString("utf8");
    }

    const scripts = inspectScriptsFromHtml(html, parsedTarget.origin);
    const thirdPartyCount = scripts.filter((s) => s.kind === "third-party").length;
    const inlineCount = scripts.filter((s) => s.kind === "inline").length;
    const thirdPartyWithSri = scripts.filter((s) => s.kind === "third-party" && s.hasSri).length;

    let score = 40;
    if (headerObj.contentSecurityPolicy) score += 25;
    else if (headerObj.contentSecurityPolicyReportOnly) score += 10;
    if (headerObj.strictTransportSecurity) score += 12;
    if (headerObj.xFrameOptions) score += 8;
    if (headerObj.xContentTypeOptions) score += 8;
    if (headerObj.referrerPolicy) score += 7;
    if (thirdPartyCount > 0 && thirdPartyWithSri < thirdPartyCount) {
      score = Math.max(20, score - 10);
    }

    const result = {
      scanned: true,
      targetUrl,
      statusCode: response.status,
      scannedAt: new Date().toISOString(),
      score: Math.min(100, score),
      headers: headerObj,
      summary: {
        totalScripts: scripts.length,
        firstPartyScripts: scripts.filter((s) => s.kind === "first-party").length,
        thirdPartyScripts: thirdPartyCount,
        inlineScripts: inlineCount,
        thirdPartyWithSri,
      },
      scripts,
    };

    integrityCache.set(cacheKey, result, 60_000);
    return res.json(result);
  } catch (err) {
    console.warn("[Firewall] scanPageIntegrity failed:", err?.message);
    return res.json({
      scanned: false,
      reason: err?.message || "Failed to inspect target page",
      targetUrl: null,
      headers: {},
      scripts: [],
      score: null,
    });
  }
};

// ---------------------------------------------------------------------------
// 7. Automated SDK Middleware PR Setup (@swapnil454/tracepilot/firewall)
// ---------------------------------------------------------------------------
async function getGithubTokenForUser(userId) {
  const connected = await ConnectedAccount.findOne({
    userId,
    provider: "github",
    status: "connected",
  });
  if (connected?.accessTokenEncrypted) return decryptSecret(connected.accessTokenEncrypted);
  if (connected?.accessToken) return connected.accessToken;
  const user = await User.findById(userId);
  if (user?.githubAccessTokenEncrypted) return decryptSecret(user.githubAccessTokenEncrypted);
  return null;
}

export const analyzeFirewallStack = async (req, res) => {
  try {
    const projectId = String(req.params.projectId || "").trim();
    const force = req.query.force === "1";
    const project = await Project.findById(projectId).lean();
    if (!project) return res.status(404).json({ error: "Project not found" });

    const token = await getGithubTokenForUser(req.user.userId);
    if (!token) {
      return res.status(400).json({ error: "GitHub account is not connected" });
    }

    const fullAnalysis = await analyzeFirewallRepository(project, token, { force });
    return res.json({ analysis: sanitizeAnalysisForClient(fullAnalysis) });
  } catch (err) {
    console.warn("[Firewall] analyzeFirewallStack failed:", err?.message);
    return res.status(err?.response?.status === 404 ? 404 : 500).json({
      error: err?.response?.data?.message || err?.message || "Failed to analyze project stack",
    });
  }
};

export const verifyFirewallSetup = async (req, res) => {
  try {
    const projectId = String(req.params.projectId || "").trim();
    const project = await Project.findById(projectId).lean();
    if (!project) return res.status(404).json({ error: "Project not found" });

    const [token, urlGroups] = await Promise.all([
      getGithubTokenForUser(req.user.userId),
      resolveProjectLiveUrls(project._id, { includeBackend: true }),
    ]);

    let analyticsUrl = process.env.ANALYTICS_API_URL || "http://localhost:4318";
    if (analyticsUrl.includes(process.env.RENDER_EXTERNAL_URL || "deployraai.onrender.com")) {
      analyticsUrl = "http://localhost:4318";
    }
    const cookieName = process.env.COOKIE_NAME || "deployai_token";
    const cookieToken = req.cookies?.[cookieName];
    const authHeader = cookieToken ? `Bearer ${cookieToken}` : req.headers.authorization || "";

    const verification = await verifyFirewallDeployment({
      project,
      githubToken: token,
      liveUrls: urlGroups,
      assertSafeHost: assertTargetHostSafe,
      analyticsApiUrl: analyticsUrl,
      authHeader,
    });

    // Persist exact verification verdict so setup/verify buttons hide once active and reappear if removed
    const isVerified = verification.overallStatus === "verified";
    await FirewallConfig.updateOne(
      { projectId: project._id },
      {
        $set: {
          sdkVerification: {
            verified: isVerified,
            lastVerifiedAt: new Date(),
            lastCommitSha: verification.analysis?.baseSha || null,
            filePath: verification.checks?.repository?.filePath || null,
            reason: verification.summary,
          },
        },
      }
    ).catch(() => {});

    return res.json(verification);
  } catch (err) {
    console.error("[Firewall] verifyFirewallSetup failed:", err?.message);
    return res.status(500).json({ error: err?.message || "Failed to verify firewall setup" });
  }
};

export const setupFirewallPr = async (req, res) => {
  try {
    const projectId = String(req.params.projectId || "").trim();
    const project = await Project.findById(projectId).lean();
    if (!project) return res.status(404).json({ error: "Project not found" });

    const token = await getGithubTokenForUser(req.user.userId);
    if (!token) {
      return res.status(400).json({ error: "GitHub account is not connected" });
    }

    const result = await executeFirewallSetupPr(project, token);
    if (result.prNumber) {
      await recordAuditLog({
        projectId: project._id,
        userId: req.user.userId,
        actor: req.user.email || req.user.username || "workspace-user",
        actionType: "sdk_pr_opened",
        summary: `Opened SDK integration PR #${result.prNumber} (${result.filePath})`,
        details: {
          prUrl: result.prUrl,
          branchName: result.branchName,
          targetPath: result.filePath,
          strategy: result.framework,
        },
      });
    }

    return res.json(result);
  } catch (err) {
    const ghMsg = err?.response?.data?.message;
    const status = err?.statusCode || (err?.response?.status && err.response.status >= 400 && err.response.status < 500 ? err.response.status : 500);
    console.error("[Firewall] setupFirewallPr failed:", ghMsg || err?.message);
    return res.status(status).json({
      error: ghMsg || err?.message || "Failed to create Firewall SDK PR",
      ...(err?.analysis ? { analysis: err.analysis } : {}),
    });
  }
};
