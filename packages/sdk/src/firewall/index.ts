export type FirewallAction = 'allow' | 'deny' | 'challenge' | 'log' | 'rate_limit';

export interface FirewallRule {
  id: string;
  name: string;
  enabled: boolean;
  priority: number;
  action: FirewallAction;
  conditionField: 'path' | 'ip' | 'country' | 'user_agent' | 'method' | 'query';
  operator: 'eq' | 'neq' | 'contains' | 'starts_with';
  value: string;
  rateLimitMax?: number;
  rateLimitWindowSec?: number;
}

export interface FirewallIpEntry {
  id: string;
  ipOrCidr: string;
  action: 'deny' | 'bypass';
  notes?: string;
}

export interface FirewallPolicy {
  firewallEnabled: boolean;
  attackModeEnabled: boolean;
  systemMitigationsEnabled: boolean;
  aiBotsMode?: 'allow' | 'log' | 'block';
  botProtectionMode: 'off' | 'log' | 'challenge' | 'block';
  rules: FirewallRule[];
  ipBlocks: FirewallIpEntry[];
  updatedAt?: string;
}

export interface FirewallOptions {
  projectId?: string;
  apiUrl?: string;
  ingestorUrl?: string;
  policyRefreshMs?: number;
  failOpen?: boolean;
  /** Sample rate (0..1) for Allowed traffic telemetry to minimize bandwidth/storage (default 1.0) */
  allowSampleRate?: number;
}

interface TelemetryEvent {
  action: FirewallAction;
  ruleId: string;
  ruleName: string;
  method: string;
  path: string;
  statusCode: number;
  country: string;
  ip: string;
  botCategory: 'browser' | 'verified_bot' | 'automation' | 'scraper' | 'unknown';
  userAgent: string;
  reason: string;
  ts: number;
}

const DEFAULT_API_URL = 'https://deployraai.onrender.com';

const MAX_RL_KEYS = 8192;
const MAX_TELEMETRY_QUEUE = 500;
const FLUSH_BATCH_SIZE = 15;
const FLUSH_INTERVAL_MS = 2000;
const COLD_POLICY_WAIT_MS = 800;

const rlCounters = new Map<string, { count: number; resetAt: number }>();

const DEFAULT_POLICY: FirewallPolicy = {
  firewallEnabled: true,
  attackModeEnabled: false,
  systemMitigationsEnabled: true,
  aiBotsMode: 'allow',
  botProtectionMode: 'off',
  rules: [],
  ipBlocks: [],
};

function readEnv(k: string): string {
  try {
    if (typeof process !== 'undefined' && process.env && process.env[k]) {
      return String(process.env[k]);
    }
  } catch {}
  return '';
}

function isAiCrawlerUa(ua: string): boolean {
  if (!ua) return false;
  const lower = ua.toLowerCase();
  return (
    lower.includes('gptbot') ||
    lower.includes('claudebot') ||
    lower.includes('claude-web') ||
    lower.includes('anthropic-ai') ||
    lower.includes('bytespider') ||
    lower.includes('ccbot') ||
    lower.includes('perplexitybot') ||
    lower.includes('oai-searchbot') ||
    lower.includes('google-extended') ||
    lower.includes('cohere-ai')
  );
}

function isProtectedHealthOrStaticPath(path: string): boolean {
  const lp = path.toLowerCase();
  return (
    lp === '/health' ||
    lp === '/healthz' ||
    lp === '/_health' ||
    lp === '/readyz' ||
    lp.startsWith('/_next/static/') ||
    lp.startsWith('/_next/image') ||
    lp === '/favicon.ico'
  );
}

function classifyBot(ua: string): TelemetryEvent['botCategory'] {
  if (!ua) return 'unknown';
  const lower = ua.toLowerCase();
  if (
    lower.includes('googlebot') ||
    lower.includes('bingbot') ||
    lower.includes('duckduckbot') ||
    lower.includes('applebot') ||
    lower.includes('vercel') ||
    lower.includes('deployai-monitor') ||
    lower.includes('deployrafirewallverifier') ||
    lower.includes('uptimerobot')
  ) {
    return 'verified_bot';
  }
  if (isAiCrawlerUa(lower)) {
    return 'scraper';
  }
  if (
    lower.includes('curl/') ||
    lower.includes('wget/') ||
    lower.includes('python-requests') ||
    lower.includes('httpx') ||
    lower.includes('axios/') ||
    lower.includes('go-http-client') ||
    lower.includes('postmanruntime') ||
    lower.includes('insomnia')
  ) {
    return 'automation';
  }
  if (
    lower.includes('headlesschrome') ||
    lower.includes('puppeteer') ||
    lower.includes('playwright') ||
    lower.includes('selenium') ||
    lower.includes('scrapy') ||
    lower.includes('bot') ||
    lower.includes('spider') ||
    lower.includes('crawler')
  ) {
    return 'scraper';
  }
  if (
    lower.includes('mozilla/') ||
    lower.includes('chrome/') ||
    lower.includes('safari/') ||
    lower.includes('firefox/') ||
    lower.includes('edg/')
  ) {
    return 'browser';
  }
  return 'unknown';
}

function matchesSystemMitigation(path: string, query: string): string | null {
  const lp = path.toLowerCase();
  if (
    lp.includes('/.env') ||
    lp.includes('/.git/') ||
    lp.endsWith('/wp-login.php') ||
    lp.endsWith('/xmlrpc.php') ||
    lp.includes('/etc/passwd') ||
    lp.includes('..%2f') ||
    lp.includes('../')
  ) {
    return 'path-probe';
  }
  if (query) {
    const lq = query.toLowerCase();
    if (
      lq.includes('union select') ||
      lq.includes('union%20select') ||
      lq.includes('<script') ||
      lq.includes('%3cscript') ||
      lq.includes('javascript:') ||
      lq.includes('sleep(')
    ) {
      return 'sqli-xss-probe';
    }
  }
  return null;
}

function ipMatchesEntry(clientIp: string, entryIp: string): boolean {
  const c = clientIp.trim();
  const e = entryIp.trim();
  if (!c || !e) return false;
  if (c === e) return true;
  if (e.includes('/')) {
    const [base, bitsStr] = e.split('/');
    const bits = Number(bitsStr);
    const cp = c.split('.').map(Number);
    const bp = base.split('.').map(Number);
    if (cp.length === 4 && bp.length === 4 && Number.isFinite(bits) && bits >= 8 && bits <= 32) {
      const cNum = ((cp[0] << 24) | (cp[1] << 16) | (cp[2] << 8) | cp[3]) >>> 0;
      const bNum = ((bp[0] << 24) | (bp[1] << 16) | (bp[2] << 8) | bp[3]) >>> 0;
      const mask = bits === 32 ? 0xffffffff : (~((1 << (32 - bits)) - 1)) >>> 0;
      return (cNum & mask) === (bNum & mask);
    }
  }
  return false;
}

function checkRateLimit(ruleId: string, ip: string, maxReq: number, windowSec: number): boolean {
  const now = Date.now();
  const key = `${ruleId}:${ip}`;
  const current = rlCounters.get(key);

  if (!current || now >= current.resetAt) {
    if (rlCounters.size >= MAX_RL_KEYS) {
      let removed = 0;
      for (const k of rlCounters.keys()) {
        rlCounters.delete(k);
        if (++removed >= 500) break;
      }
    }
    rlCounters.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    return false;
  }

  current.count += 1;
  return current.count > maxReq;
}

function matchRuleCondition(
  rule: FirewallRule,
  req: { path: string; query: string; method: string; ip: string; country: string; userAgent: string }
): boolean {
  const target = (rule.value || '').trim().toLowerCase();
  if (!target) return false;

  let actual = '';
  switch (rule.conditionField) {
    case 'path':
      actual = req.path.toLowerCase();
      break;
    case 'ip':
      if (rule.operator === 'eq') return ipMatchesEntry(req.ip, target);
      if (rule.operator === 'neq') return !ipMatchesEntry(req.ip, target);
      actual = req.ip.toLowerCase();
      break;
    case 'country':
      actual = req.country.toLowerCase();
      break;
    case 'user_agent':
      actual = req.userAgent.toLowerCase();
      break;
    case 'method':
      actual = req.method.toLowerCase();
      break;
    case 'query':
      actual = req.query.toLowerCase();
      break;
    default:
      return false;
  }

  switch (rule.operator) {
    case 'eq':
      return actual === target;
    case 'neq':
      return actual !== target;
    case 'starts_with':
      return actual.startsWith(target);
    case 'contains':
      return actual.includes(target);
    default:
      return false;
  }
}

export function evaluateFirewallRequest(
  req: { path: string; query: string; method: string; ip: string; country: string; userAgent: string },
  policy: FirewallPolicy
): {
  action: FirewallAction;
  ruleId: string;
  ruleName: string;
  reason: string;
  botCategory: TelemetryEvent['botCategory'];
} {
  const botCategory = classifyBot(req.userAgent);

  if (!policy.firewallEnabled) {
    return { action: 'allow', ruleId: 'disabled', ruleName: 'Firewall Disabled', reason: 'bypass', botCategory };
  }

  // 1. Persistent IP Bypass / Block list
  for (const entry of policy.ipBlocks || []) {
    if (ipMatchesEntry(req.ip, entry.ipOrCidr)) {
      if (entry.action === 'bypass') {
        return {
          action: 'allow',
          ruleId: `ip-bypass-${entry.id}`,
          ruleName: 'IP Allowlist',
          reason: entry.notes || 'persistent-bypass',
          botCategory,
        };
      }
      return {
        action: 'deny',
        ruleId: `ip-block-${entry.id}`,
        ruleName: 'IP Blocklist',
        reason: entry.notes || 'persistent-ip-block',
        botCategory,
      };
    }
  }

  // 2. Custom Priority-Ordered Rules
  const sortedRules = [...(policy.rules || [])]
    .filter((r) => r.enabled)
    .sort((a, b) => (a.priority || 100) - (b.priority || 100));

  for (const rule of sortedRules) {
    if (!matchRuleCondition(rule, req)) continue;

    if (rule.action === 'rate_limit') {
      const exceeded = checkRateLimit(
        rule.id,
        req.ip,
        Math.max(1, rule.rateLimitMax || 60),
        Math.max(1, rule.rateLimitWindowSec || 60)
      );
      if (exceeded) {
        return {
          action: 'rate_limit',
          ruleId: rule.id,
          ruleName: rule.name,
          reason: `rate-limit:${rule.rateLimitMax || 60}/${rule.rateLimitWindowSec || 60}s`,
          botCategory,
        };
      }
      continue;
    }

    return {
      action: rule.action,
      ruleId: rule.id,
      ruleName: rule.name,
      reason: `rule:${rule.conditionField}:${rule.operator}`,
      botCategory,
    };
  }

  // Never break CORS preflight checks or platform healthcheck endpoints (destruction prevention)
  if (req.method === 'OPTIONS' || isProtectedHealthOrStaticPath(req.path)) {
    return { action: 'allow', ruleId: 'safe-bypass', ruleName: 'Safe Bypass', reason: 'safe-path', botCategory };
  }

  // 3. System Mitigations (zero-cost probe protection)
  if (policy.systemMitigationsEnabled) {
    const hit = matchesSystemMitigation(req.path, req.query);
    if (hit) {
      return {
        action: 'deny',
        ruleId: 'system-mitigation',
        ruleName: 'System Mitigations',
        reason: hit,
        botCategory,
      };
    }
  }

  // 3.5 AI Crawler Control
  if (policy.aiBotsMode && policy.aiBotsMode !== 'allow' && isAiCrawlerUa(req.userAgent)) {
    return {
      action: policy.aiBotsMode === 'block' ? 'deny' : 'log',
      ruleId: 'ai-crawler-policy',
      ruleName: 'AI Crawlers',
      reason: `ai-bot:${policy.aiBotsMode}`,
      botCategory,
    };
  }

  // 4. Bot Protection Policy
  if (policy.botProtectionMode !== 'off' && (botCategory === 'automation' || botCategory === 'scraper')) {
    const botAction: FirewallAction =
      policy.botProtectionMode === 'block'
        ? 'deny'
        : policy.botProtectionMode === 'challenge'
          ? 'challenge'
          : 'log';
    return {
      action: botAction,
      ruleId: 'bot-protection',
      ruleName: 'Bot Management',
      reason: `bot:${botCategory}`,
      botCategory,
    };
  }

  // 5. Attack Challenge Mode
  if (policy.attackModeEnabled && botCategory !== 'verified_bot') {
    return {
      action: 'challenge',
      ruleId: 'attack-mode',
      ruleName: 'Attack Challenge Mode',
      reason: 'attack-mode-active',
      botCategory,
    };
  }

  return { action: 'allow', ruleId: 'default', ruleName: 'Default Allow', reason: 'clean', botCategory };
}

class FirewallRuntimeClient {
  private policy: FirewallPolicy = DEFAULT_POLICY;
  private lastPolicyFetch = 0;
  private policyPromise: Promise<FirewallPolicy> | null = null;
  private queue: TelemetryEvent[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly projectId: string;
  private readonly policyUrl: string;
  private readonly ingestUrl: string;
  private readonly refreshMs: number;
  private readonly allowSampleRate: number;

  constructor(opts: FirewallOptions = {}) {
    this.projectId = (
      opts.projectId ||
      readEnv('TRACEPILOT_PROJECT_ID') ||
      readEnv('NEXT_PUBLIC_TRACEPILOT_PROJECT_ID') ||
      readEnv('DEPLOYAI_PROJECT_ID') ||
      ''
    ).trim();

    const apiUrl = (opts.apiUrl || readEnv('DEPLOYAI_API_URL') || DEFAULT_API_URL).replace(/\/+$/, '');
    const explicitIngestor = (opts.ingestorUrl || readEnv('TRACEPILOT_INGESTOR_URL') || '').replace(/\/+$/, '');

    this.policyUrl = this.projectId ? `${apiUrl}/api/firewall/${encodeURIComponent(this.projectId)}/policy` : '';
    // Default through main API gateway so embedded ingestor + MongoDB->Postgres auto-sync always catch telemetry
    this.ingestUrl = this.projectId
      ? explicitIngestor
        ? `${explicitIngestor}/v1/firewall?projectId=${encodeURIComponent(this.projectId)}`
        : `${apiUrl}/api/observability/firewall?projectId=${encodeURIComponent(this.projectId)}`
      : '';
    this.refreshMs = Math.max(10_000, opts.policyRefreshMs || 15_000);
    this.allowSampleRate =
      typeof opts.allowSampleRate === 'number' ? Math.max(0, Math.min(1, opts.allowSampleRate)) : 1;
  }

  private refreshPolicy(): Promise<FirewallPolicy> {
    if (!this.policyUrl) return Promise.resolve(this.policy);
    if (this.policyPromise) return this.policyPromise;

    this.policyPromise = fetch(this.policyUrl, {
      headers: { 'x-tracepilot-project-id': this.projectId },
      signal: AbortSignal.timeout(2500),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data === 'object') {
          this.policy = {
            firewallEnabled: data.firewallEnabled !== false,
            attackModeEnabled: Boolean(data.attackModeEnabled),
            systemMitigationsEnabled: data.systemMitigationsEnabled !== false,
            aiBotsMode: data.aiBotsMode || 'allow',
            botProtectionMode: data.botProtectionMode || 'off',
            rules: Array.isArray(data.rules) ? data.rules : [],
            ipBlocks: Array.isArray(data.ipBlocks) ? data.ipBlocks : [],
          };
        }
        this.lastPolicyFetch = Date.now();
        return this.policy;
      })
      .catch(() => {
        this.lastPolicyFetch = Date.now();
        return this.policy;
      })
      .finally(() => {
        this.policyPromise = null;
      });

    return this.policyPromise;
  }

  /**
   * Cold-start safe policy fetcher:
   * - On first invocation in an isolate (`lastPolicyFetch === 0`), awaits up to 800ms (fail-open)
   *   so custom `log`, `deny`, `rate_limit`, and bot rules apply on Request #1.
   * - On warm requests, returns cached policy in 0ms and refreshes asynchronously via `waitUntil`.
   */
  async ensurePolicy(waitCtx?: { waitUntil?: (p: Promise<any>) => void }): Promise<FirewallPolicy> {
    if (!this.policyUrl) return this.policy;
    const now = Date.now();

    if (this.lastPolicyFetch === 0) {
      const p = this.refreshPolicy();
      await Promise.race([
        p,
        new Promise<void>((resolve) => setTimeout(resolve, COLD_POLICY_WAIT_MS)),
      ]);
      if (typeof waitCtx?.waitUntil === 'function') {
        waitCtx.waitUntil(p);
      }
      return this.policy;
    }

    if (now - this.lastPolicyFetch > this.refreshMs) {
      const p = this.refreshPolicy();
      if (typeof waitCtx?.waitUntil === 'function') {
        waitCtx.waitUntil(p);
      }
    }
    return this.policy;
  }

  getPolicy(): FirewallPolicy {
    const now = Date.now();
    if (this.policyUrl && !this.policyPromise && now - this.lastPolicyFetch > this.refreshMs) {
      this.refreshPolicy().catch(() => {});
    }
    return this.policy;
  }

  recordEvent(ev: TelemetryEvent, waitCtx?: { waitUntil?: (p: Promise<any>) => void }) {
    if (!this.ingestUrl) return;
    if (ev.action === 'allow' && this.allowSampleRate < 1 && Math.random() > this.allowSampleRate) {
      return;
    }

    if (this.queue.length >= MAX_TELEMETRY_QUEUE) {
      this.queue.shift();
    }
    this.queue.push(ev);

    const hasWaitUntil = typeof waitCtx?.waitUntil === 'function';
    const isHighSignal = ev.action !== 'allow';

    if (isHighSignal || hasWaitUntil || this.queue.length >= FLUSH_BATCH_SIZE) {
      const p = this.flushAsync();
      if (hasWaitUntil) {
        try {
          waitCtx!.waitUntil!(p);
        } catch {}
      }
    } else if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => {
        this.flushAsync().catch(() => {});
      }, FLUSH_INTERVAL_MS);
    }
  }

  flushAsync(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.queue.length === 0 || !this.ingestUrl) return Promise.resolve();

    const batch = this.queue.splice(0, FLUSH_BATCH_SIZE);
    return fetch(this.ingestUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tracepilot-project-id': this.projectId,
      },
      body: JSON.stringify({ projectId: this.projectId, events: batch }),
      signal: AbortSignal.timeout(3500),
    })
      .then(() => {})
      .catch(() => {});
  }
}

/**
 * Express middleware: enforces Deployra WAF rules cleanly with bounded memory & async telemetry.
 */
export function createFirewallMiddleware(opts: FirewallOptions = {}) {
  const client = new FirewallRuntimeClient(opts);

  return async (req: any, res: any, next: any) => {
    try {
      const rawIp =
        (typeof req.headers?.['cf-connecting-ip'] === 'string' && req.headers['cf-connecting-ip']) ||
        (typeof req.headers?.['x-forwarded-for'] === 'string' && req.headers['x-forwarded-for'].split(',')[0].trim()) ||
        req.ip ||
        '0.0.0.0';
      const country = String(
        req.headers?.['cf-ipcountry'] ||
          req.headers?.['x-vercel-ip-country'] ||
          req.headers?.['x-country'] ||
          'Unknown'
      ).slice(0, 8);
      const userAgent = String(req.headers?.['user-agent'] || '').slice(0, 200);
      const rawUrl = String(req.originalUrl || req.url || req.path || '/');
      const qIdx = rawUrl.indexOf('?');
      const path = qIdx >= 0 ? rawUrl.slice(0, qIdx) || '/' : rawUrl || '/';
      const query = qIdx >= 0 ? rawUrl.slice(qIdx + 1) : '';
      const method = String(req.method || 'GET').toUpperCase();

      try {
        if (!res.headersSent && typeof res.setHeader === 'function') {
          res.setHeader('x-deployra-firewall', 'active');
        }
      } catch {}

      const policy = await client.ensurePolicy();
      const decision = evaluateFirewallRequest({ path, query, method, ip: rawIp, country, userAgent }, policy);

      if (decision.action === 'deny' || decision.action === 'challenge') {
        const statusCode = 403;
        client.recordEvent({
          ...decision,
          method,
          path,
          statusCode,
          country,
          ip: rawIp,
          userAgent,
          ts: Date.now(),
        });
        return res.status(statusCode).json({
          error: decision.action === 'challenge' ? 'Security Verification Required' : 'Blocked by Deployra Firewall',
          rule: decision.ruleName,
          reason: decision.reason,
        });
      }

      if (decision.action === 'rate_limit') {
        const statusCode = 429;
        try {
          res.setHeader?.('Retry-After', '60');
        } catch {}
        client.recordEvent({
          ...decision,
          method,
          path,
          statusCode,
          country,
          ip: rawIp,
          userAgent,
          ts: Date.now(),
        });
        return res.status(statusCode).json({
          error: 'Too Many Requests — Rate Limited by Deployra Firewall',
          rule: decision.ruleName,
        });
      }

      let recorded = false;
      const emitFinishEvent = () => {
        if (recorded) return;
        recorded = true;
        client.recordEvent({
          action: decision.action,
          ruleId: decision.ruleId,
          ruleName: decision.ruleName,
          method,
          path,
          statusCode: Number(res.statusCode || 200),
          country,
          ip: rawIp,
          botCategory: decision.botCategory,
          userAgent,
          reason: decision.reason,
          ts: Date.now(),
        });
      };

      res.on?.('finish', emitFinishEvent);
      res.on?.('close', emitFinishEvent);

      return next();
    } catch {
      return next();
    }
  };
}

/**
 * Next.js Edge / Middleware wrapper: evaluates rules cleanly before user middleware
 * and uses NextFetchEvent.waitUntil so policy sync & telemetry never drop on serverless isolates.
 */
export function withFirewall(
  nextHandler?: (req: any, event?: any) => any,
  opts: FirewallOptions = {}
) {
  const client = new FirewallRuntimeClient(opts);

  return async (req: any, event?: any) => {
    try {
      const headers = req?.headers;
      const getHeader = (name: string) =>
        typeof headers?.get === 'function' ? headers.get(name) || '' : headers?.[name] || '';

      const rawIp =
        getHeader('cf-connecting-ip') ||
        getHeader('x-forwarded-for').split(',')[0].trim() ||
        req?.ip ||
        '0.0.0.0';
      const country = (
        getHeader('cf-ipcountry') ||
        getHeader('x-vercel-ip-country') ||
        req?.geo?.country ||
        'Unknown'
      ).slice(0, 8);
      const userAgent = getHeader('user-agent').slice(0, 200);
      const path = String(req?.nextUrl?.pathname || '/');
      const query = String(req?.nextUrl?.search || '');
      const method = String(req?.method || 'GET').toUpperCase();

      const policy = await client.ensurePolicy(event);
      const decision = evaluateFirewallRequest({ path, query, method, ip: rawIp, country, userAgent }, policy);

      if (decision.action === 'deny' || decision.action === 'challenge' || decision.action === 'rate_limit') {
        const statusCode = decision.action === 'rate_limit' ? 429 : 403;
        client.recordEvent(
          {
            ...decision,
            method,
            path,
            statusCode,
            country,
            ip: rawIp,
            userAgent,
            ts: Date.now(),
          },
          event
        );
        return new Response(
          JSON.stringify({
            error:
              decision.action === 'rate_limit'
                ? 'Too Many Requests — Rate Limited by Deployra Firewall'
                : decision.action === 'challenge'
                  ? 'Security Verification Required'
                  : 'Blocked by Deployra Firewall',
            rule: decision.ruleName,
          }),
          {
            status: statusCode,
            headers: {
              'Content-Type': 'application/json',
              'x-deployra-firewall': 'active',
              ...(statusCode === 429 ? { 'Retry-After': '60' } : {}),
            },
          }
        );
      }

      const res = nextHandler ? await nextHandler(req, event) : undefined;
      try {
        res?.headers?.set?.('x-deployra-firewall', 'active');
      } catch {}

      client.recordEvent(
        {
          action: decision.action,
          ruleId: decision.ruleId,
          ruleName: decision.ruleName,
          method,
          path,
          statusCode: Number(res?.status || 200),
          country,
          ip: rawIp,
          botCategory: decision.botCategory,
          userAgent,
          reason: decision.reason,
          ts: Date.now(),
        },
        event
      );
      return res;
    } catch {
      return nextHandler ? nextHandler(req, event) : undefined;
    }
  };
}

let browserShieldInitialized = false;

/**
 * Browser Security Shield for Frontend-Only SPAs (React/Vite/Static).
 * Monitors headless/webdriver automation, XSS query probes, and reports non-blocking security telemetry.
 */
export function initBrowserFirewallShield(opts: FirewallOptions = {}): () => void {
  if (typeof window === 'undefined' || browserShieldInitialized) return () => {};
  browserShieldInitialized = true;

  const projectId = (
    opts.projectId ||
    readEnv('NEXT_PUBLIC_TRACEPILOT_PROJECT_ID') ||
    readEnv('VITE_TRACEPILOT_PROJECT_ID') ||
    ''
  ).trim();
  if (!projectId) return () => {};

  const apiUrl = (opts.apiUrl || DEFAULT_API_URL).replace(/\/+$/, '');
  const ingestUrl = `${apiUrl}/api/observability/firewall?projectId=${encodeURIComponent(projectId)}`;

  const emitBrowserEvent = (ev: Omit<TelemetryEvent, 'ip' | 'country' | 'ts'>) => {
    const payload = JSON.stringify({
      projectId,
      events: [{ ...ev, ip: '0.0.0.0', country: 'Unknown', ts: Date.now() }],
    });
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([payload], { type: 'application/json' });
        navigator.sendBeacon(ingestUrl, blob);
        return;
      }
      fetch(ingestUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-tracepilot-project-id': projectId },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    } catch {}
  };

  try {
    const path = String(window.location?.pathname || '/');
    const query = String(window.location?.search || '');
    const ua = String(typeof navigator !== 'undefined' ? navigator.userAgent : '').slice(0, 200);
    const isWebdriver = Boolean(typeof navigator !== 'undefined' && (navigator as any).webdriver);
    const probeHit = matchesSystemMitigation(path, query);

    let action: FirewallAction = 'allow';
    let ruleId = 'browser-shield';
    let ruleName = 'Browser Shield';
    let reason = 'clean-spa-visit';
    let botCategory: TelemetryEvent['botCategory'] = classifyBot(ua);

    if (probeHit) {
      action = 'log';
      ruleId = 'browser-xss-probe';
      ruleName = 'SPA Query Guard';
      reason = probeHit;
    } else if (isWebdriver) {
      action = 'log';
      ruleId = 'browser-webdriver';
      ruleName = 'Headless Automation Signal';
      reason = 'navigator-webdriver';
      botCategory = 'scraper';
    }

    emitBrowserEvent({
      action,
      ruleId,
      ruleName,
      method: 'GET',
      path,
      statusCode: 200,
      botCategory,
      userAgent: ua,
      reason,
    });
  } catch {}

  return () => {
    browserShieldInitialized = false;
  };
}
