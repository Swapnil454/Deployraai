import express from "express";
import rateLimit from "express-rate-limit";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from 'path';
import { fileURLToPath } from 'url';
import { oauthRouter, apiAuthRouter } from "./routes/auth.routes.js";
import githubRoutes from "./routes/github.routes.js";
import projectRoutes from "./routes/project.routes.js";
import integrationRoutes from "./routes/integration.routes.js";
import fixPrRoutes from "./routes/fixPr.routes.js";
import deploymentRoutes from "./routes/deployment.routes.js";
import domainRoutes from "./routes/domain.routes.js";
import monitoringRoutes from "./routes/monitoring.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import workflowRoutes from "./routes/workflow.routes.js";
import supportRoutes from "./routes/support.routes.js";
import observabilityRoutes from "./routes/observability.routes.js";
import alertRoutes from "./routes/alert.routes.js";
import issueRoutes from "./routes/issue.routes.js";
import statusRoutes from "./routes/status.routes.js";
import sloRoutes from "./routes/slo.routes.js";
import statusComponentRoutes from "./routes/statusComponent.routes.js";
import logPipelinesRoutes from "./routes/logPipelines.routes.js";
import incidentRoutes from "./routes/incident.routes.js";
import internalRoutes from "./routes/internal.routes.js";
import uptimeCronRoutes from "./routes/uptimeCron.routes.js";
import firewallRoutes from "./routes/firewall.routes.js";
import environmentRoutes from "./routes/environment.routes.js";
import agentRoutes from "./routes/agent.routes.js";
import securityScanRoutes from "./routes/securityScan.routes.js";
import sandboxRoutes from "./routes/sandbox.routes.js";
import { handleGithubWebhook } from "./controllers/githubWebhook.controller.js";
import { getPublicFirewallPolicy } from "./controllers/firewall.controller.js";
import { externalApiLimiter, uploadAndProxyLimiter } from "./middleware/rateLimit.middleware.js";
import "./workflows/index.js"; // Register workflows

const app = express();
app.set('trust proxy', 1);

app.use(cookieParser());
// GitHub PR Webhook needs exact raw bytes BEFORE express.json() for HMAC-SHA256 verification
const webhookLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many webhook deliveries" }
});
app.post("/api/webhooks/github", webhookLimiter, express.raw({ type: "application/json", limit: "2mb" }), handleGithubWebhook);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false, limit: '2mb' }));

const OPEN_INGEST_ALLOW_HEADERS = "Content-Type, Authorization, x-project-id, x-tracepilot-project-id, x-service-name, x-profile-type, x-rum-key, x-deploy-id, x-yourplatform-project, x-yourplatform-deploy, traceparent, tracestate, baggage";

function openIngestCors(req, res, next) {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.header("Access-Control-Allow-Headers", req.headers["access-control-request-headers"] || OPEN_INGEST_ALLOW_HEADERS);
    res.header("Access-Control-Max-Age", "86400");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
}

// Analytics and telemetry ingest endpoints are called from arbitrary user websites
// and instrumented fetch calls that carry W3C traceparent headers.
app.use("/api/analytics", openIngestCors);
app.use("/api/observability/traces", openIngestCors);
app.use("/api/observability/rum", openIngestCors);
app.use("/api/observability/vitals", openIngestCors);
app.use("/api/observability/v1/vitals", openIngestCors);
app.use("/api/observability/firewall", openIngestCors);
app.use("/api/observability/profiles/v1", openIngestCors);

const firewallPolicyLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many policy polls" },
});
app.options("/api/firewall/:projectId/policy", openIngestCors);
app.get("/api/firewall/:projectId/policy", openIngestCors, firewallPolicyLimiter, getPublicFirewallPolicy);

app.use("/api/analytics", externalApiLimiter, async (req, res, next) => {
    try {
        const { default: router } = await import("./routes/analytics.routes.js");
        return router(req, res, next);
    } catch (err) {
        next(err);
    }
});

app.use("/api/observability", observabilityRoutes);

// CORS origin allowlist
// Set ALLOWED_ORIGINS in Render env as comma-separated list, e.g.:
//   ALLOWED_ORIGINS=https://deployraai.vercel.app,http://localhost:3000
const _rawOrigins = process.env.ALLOWED_ORIGINS || process.env.FRONTEND_URL || 'http://localhost:3000';
const ALLOWED_ORIGINS = new Set(_rawOrigins.split(',').map(o => o.trim()).filter(Boolean));
function corsOriginFn(origin, cb) {
  if (!origin) return cb(null, true);
  if (ALLOWED_ORIGINS.has(origin)) return cb(null, true);
  cb(new Error('CORS: origin ' + origin + ' is not allowed'));
}
app.use(cors({ origin: corsOriginFn, credentials: true, methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'], allowedHeaders: ['Content-Type','Authorization','X-API-Key','Cookie'] }));
app.options('/*splat', cors({ origin: corsOriginFn, credentials: true }));

const apiLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 500, // Limit each IP to 500 requests per window (5 minutes)
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again after 5 minutes' }
});

import { requireOrigin } from "./middleware/csrf.middleware.js";

// Apply rate limiting and CSRF middleware
app.use('/api/', apiLimiter, requireOrigin);
app.use('/auth/', apiLimiter, requireOrigin);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, '../public')));
app.use('/screenshots', express.static(path.join(__dirname, '../public/screenshots')));

// Mount routes
app.use("/auth", oauthRouter);
app.use("/api/auth", apiAuthRouter);
app.use("/api/github", githubRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/integrations", integrationRoutes);
app.use("/api/deployments", deploymentRoutes);
app.use("/api/fix-prs", fixPrRoutes);



app.use("/api/admin", adminRoutes);
app.use("/api/projects/:projectId/workflows", workflowRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/projects", alertRoutes);
app.use("/api/projects", issueRoutes);
app.use("/api/projects", sloRoutes);
app.use("/api/projects", statusComponentRoutes);
app.use("/api/observability/projects", logPipelinesRoutes);
app.use("/api/projects", incidentRoutes);
app.use("/api/public/status", statusRoutes);
app.use("/api/internal", internalRoutes);
app.use("/api/uptime-cron", uptimeCronRoutes);
app.use("/api/firewall", firewallRoutes);
app.use("/api/environments", environmentRoutes);
app.use("/api/agent", agentRoutes);
app.use("/api/security", securityScanRoutes);
app.use("/api/sandboxes", sandboxRoutes);

// Generic /api mounts MUST go last to prevent their global middleware from swallowing specific routes
app.use("/api", domainRoutes);
app.use("/api", monitoringRoutes);


app.get("/", (req, res) => {
    res.send({
        "status": "ok",
    })
});

app.get("/health", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({
        status: "healthy",
        service: "server",
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
    });
});
app.get("/health-1", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ status: "healthy", service: "server", endpoint: "health-1", uptime: process.uptime(), timestamp: new Date().toISOString() });
});
app.get("/health-2", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const pingCh = async (loader, rawUrl) => {
        const started = Date.now();
        let host = null;
        try { if (rawUrl) host = new URL(rawUrl).origin; } catch {}
        try {
            const client = await loader();
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 4000);
            try {
                await client.query({ query: "SELECT 1", format: "JSONEachRow", abort_signal: controller.signal });
                return { ok: true, latencyMs: Date.now() - started, host };
            } finally {
                clearTimeout(timer);
            }
        } catch (err) {
            return { ok: false, latencyMs: Date.now() - started, host, error: err?.message || "ClickHouse unreachable" };
        }
    };
    const [observability, uptime] = await Promise.all([
        pingCh(async () => (await import("./config/clickhouse.js")).clickhouse, process.env.CLICKHOUSE_URL),
        pingCh(async () => (await import("./utils/clickhouse.js")).ch, process.env.UPTIMER_CLICKHOUSE_HTTP_URL),
    ]);
    res.json({
        status: "healthy",
        service: "server",
        endpoint: "health-2",
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        clickhouse: { observability, uptime },
    });
});
app.get("/health-3", (req, res) => { res.json({ status: "healthy" }); });

// Add test endpoint
app.post("/api/test", uploadAndProxyLimiter, (req, res) => {
    res.json({ message: "Test endpoint working", body: req.body });
});

import { requireAuth } from "./middleware/auth.middleware.js";
import dns from 'dns/promises';

// Private / reserved IP ranges — must match BEFORE the actual HTTP fetch
// to prevent decimal-IP, octal-IP, and DNS-rebinding attacks.
const PROXY_PRIVATE_IP_PATTERNS = [
  /^127\./,                                           // Loopback
  /^10\./,                                            // RFC-1918 Class A
  /^192\.168\./,                                      // RFC-1918 Class C
  /^172\.(1[6-9]|2\d|3[01])\./,                      // RFC-1918 Class B
  /^169\.254\./,                                      // Link-local (cloud metadata)
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,       // RFC-6598 shared
  /^0\./,                                             // "This" network
  /^::1$/,                                            // IPv6 loopback
  /^fc00:/i,                                          // IPv6 unique local
  /^fe80:/i,                                          // IPv6 link-local
];

const isPrivateIp = (addr) => PROXY_PRIVATE_IP_PATTERNS.some(p => p.test(addr));

/**
 * Resolves the target hostname to its real IP(s) via the OS resolver.
 * Throws if any resolved address is private/reserved, which blocks:
 *  - Decimal IP encoding  (e.g. 2130706433 → 127.0.0.1)
 *  - Octal IP encoding    (e.g. 0177.0.0.1 → 127.0.0.1)
 *  - DNS Rebinding        (domain resolves to internal IP at request time)
 */
const assertProxyTargetSafe = async (parsedUrl) => {
  const hostname = parsedUrl.hostname;

  // Reject bare IPs immediately (before DNS)
  if (isPrivateIp(hostname)) {
    throw new Error(`Direct access to ${hostname} is forbidden`);
  }

  // Resolve DNS and recheck every returned address
  let addrs = [];
  try {
    const v4 = await dns.resolve4(hostname).catch(() => []);
    const v6 = await dns.resolve6(hostname).catch(() => []);
    addrs = [...v4, ...v6];
  } catch (_) {
    // Cannot resolve — refuse the request (nothing to reach anyway)
    throw new Error(`Cannot resolve hostname: ${hostname}`);
  }

  for (const addr of addrs) {
    if (isPrivateIp(addr)) {
      throw new Error(`${hostname} resolves to a private IP (${addr}) — access forbidden`);
    }
  }
};

// Proxy health check — avoids CORS when the widget pings a backend /health endpoint
app.get("/api/proxy-health", requireAuth, uploadAndProxyLimiter, async (req, res) => {
    const { url } = req.query;
    if (!url) return res.status(400).json({ error: "url query param required" });
    
    try {
        const decodedUrl = decodeURIComponent(url);
        const parsedUrl = new URL(decodedUrl);

        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
            return res.status(400).json({ error: "Invalid protocol" });
        }

        // SSRF guard: resolve DNS and validate against private IP ranges
        try {
            await assertProxyTargetSafe(parsedUrl);
        } catch (ssrfErr) {
            return res.status(403).json({ error: ssrfErr.message });
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 7000);
        
        req.on('close', () => {
            clearTimeout(timeout);
            controller.abort();
        });

        const upstream = await fetch(decodedUrl, { signal: controller.signal });
        clearTimeout(timeout);
        
        if (!res.headersSent) {
            res.status(upstream.ok ? 200 : 503).json({ ok: upstream.ok, status: upstream.status });
        }
    } catch (err) {
        if (!res.headersSent) {
            res.status(503).json({ ok: false, error: err.message });
        }
    }
});

export default app;
// trigger nodemon restart

// trigger restart 2

// trigger restart 3

// trigger restart 4

// trigger restart 5

// trigger restart 6

// trigger restart 7

// trigger restart 8

// trigger restart 9
