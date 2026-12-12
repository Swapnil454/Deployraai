import { FastifyPluginAsync } from 'fastify';
import { clickhouse } from '../clickhouse.js';
import { db } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const topologyCache = new Map<string, { data: any; expiresAt: number }>();
const pendingTopologyRequests = new Map<string, Promise<any>>();
const TOPOLOGY_CACHE_TTL_MS = 15_000;

export interface TopologyOperationMetric {
  operation: string;
  requestCount: number;
  avgLatency: number;
  p95Latency: number;
  errorCount: number;
}

export type TopologyServiceCategory =
  | 'frontend'
  | 'service'
  | 'database'
  | 'email'
  | 'ai'
  | 'payments'
  | 'auth'
  | 'storage'
  | 'cache'
  | 'queue'
  | 'messaging'
  | 'external_api'
  | 'monitor'
  | 'external_caller';

export interface TopologyNodeDetails {
  categoryLabel?: string;
  provider?: string;
  host?: string;
  port?: string;
  dbName?: string;
  protocol?: string;
  envKeys?: string[];
  packages?: string[];
  endpoints?: string[];
  platform?: string;
  liveUrls?: string[];
  discoveryProof?: string[];
}

interface InternalNode {
  id: string;
  label: string;
  type: TopologyServiceCategory;
  layer: 'core' | 'integration' | 'monitor';
  status: 'active' | 'configured' | 'degraded';
  discoverySources: Set<string>;
  sdkLanguage: string;
  reqCount: number;
  probeCount: number;
  errCount: number;
  avgLatency: number;
  p50Latency: number;
  p95Latency: number;
  details: TopologyNodeDetails;
  topOperations: TopologyOperationMetric[];
}

interface IntegrationMatch {
  id: string;
  label: string;
  category: TopologyServiceCategory;
  provider: string;
  protocol?: string;
}

const KNOWN_HOST_INTEGRATIONS: Array<{
  pattern: RegExp;
  label: string;
  category: TopologyServiceCategory;
  provider: string;
}> = [
  // Email & Transactional Mail
  { pattern: /(?:^|\.)resend\.com$/i, label: 'Resend Email API', category: 'email', provider: 'Resend' },
  { pattern: /(?:^|\.)sendgrid\.(?:com|net)$/i, label: 'SendGrid Email', category: 'email', provider: 'Twilio SendGrid' },
  { pattern: /(?:^|\.)mailgun\.(?:net|org)$/i, label: 'Mailgun Email', category: 'email', provider: 'Mailgun' },
  { pattern: /(?:^|\.)postmarkapp\.com$/i, label: 'Postmark Email', category: 'email', provider: 'Postmark' },
  { pattern: /(?:^|\.)brevo\.com$|(?:^|\.)sendinblue\.com$/i, label: 'Brevo Email API', category: 'email', provider: 'Brevo' },
  { pattern: /(?:^|\.)mailjet\.com$/i, label: 'Mailjet Email', category: 'email', provider: 'Mailjet' },
  { pattern: /^email\.[a-z0-9-]+\.amazonaws\.com$/i, label: 'AWS SES Email', category: 'email', provider: 'Amazon SES' },
  { pattern: /(?:^|\.)smtp\.|mail\./i, label: 'SMTP Mail Server', category: 'email', provider: 'SMTP' },

  // AI / LLM Providers
  { pattern: /(?:^|\.)openai\.com$/i, label: 'OpenAI API', category: 'ai', provider: 'OpenAI' },
  { pattern: /generativelanguage\.googleapis\.com$|aiplatform\.googleapis\.com$/i, label: 'Google Gemini AI', category: 'ai', provider: 'Google AI' },
  { pattern: /(?:^|\.)anthropic\.com$/i, label: 'Anthropic Claude AI', category: 'ai', provider: 'Anthropic' },
  { pattern: /(?:^|\.)groq\.com$/i, label: 'Groq AI API', category: 'ai', provider: 'Groq' },
  { pattern: /(?:^|\.)mistral\.ai$/i, label: 'Mistral AI', category: 'ai', provider: 'Mistral' },
  { pattern: /(?:^|\.)cohere\.(?:ai|com)$/i, label: 'Cohere AI', category: 'ai', provider: 'Cohere' },
  { pattern: /(?:^|\.)openrouter\.ai$/i, label: 'OpenRouter AI', category: 'ai', provider: 'OpenRouter' },
  { pattern: /(?:^|\.)replicate\.com$/i, label: 'Replicate AI', category: 'ai', provider: 'Replicate' },
  { pattern: /(?:^|\.)huggingface\.co$/i, label: 'HuggingFace Inference', category: 'ai', provider: 'HuggingFace' },
  { pattern: /(?:^|\.)perplexity\.ai$/i, label: 'Perplexity AI', category: 'ai', provider: 'Perplexity' },
  { pattern: /(?:^|\.)together\.xyz$/i, label: 'Together AI', category: 'ai', provider: 'Together AI' },

  // Payments & Billing
  { pattern: /(?:^|\.)stripe\.com$/i, label: 'Stripe Payments', category: 'payments', provider: 'Stripe' },
  { pattern: /(?:^|\.)razorpay\.com$/i, label: 'Razorpay Payments', category: 'payments', provider: 'Razorpay' },
  { pattern: /(?:^|\.)paypal\.com$/i, label: 'PayPal Payments', category: 'payments', provider: 'PayPal' },
  { pattern: /(?:^|\.)lemonsqueezy\.com$/i, label: 'Lemon Squeezy', category: 'payments', provider: 'Lemon Squeezy' },

  // Auth & Identity
  { pattern: /clerk\.(?:accounts\.dev|com)$/i, label: 'Clerk Auth', category: 'auth', provider: 'Clerk' },
  { pattern: /(?:^|\.)auth0\.com$/i, label: 'Auth0 Identity', category: 'auth', provider: 'Auth0' },
  { pattern: /oauth2\.googleapis\.com$|accounts\.google\.com$/i, label: 'Google OAuth', category: 'auth', provider: 'Google Identity' },

  // Storage & Media
  { pattern: /\.s3[.-][a-z0-9-]*\.?amazonaws\.com$|^s3\.amazonaws\.com$/i, label: 'AWS S3 Storage', category: 'storage', provider: 'Amazon S3' },
  { pattern: /\.r2\.cloudflarestorage\.com$/i, label: 'Cloudflare R2', category: 'storage', provider: 'Cloudflare R2' },
  { pattern: /(?:^|\.)cloudinary\.com$/i, label: 'Cloudinary Media', category: 'storage', provider: 'Cloudinary' },
  { pattern: /(?:^|\.)uploadthing\.com$/i, label: 'UploadThing Storage', category: 'storage', provider: 'UploadThing' },

  // Messaging / Webhooks / Notifications
  { pattern: /(?:^|\.)slack\.com$/i, label: 'Slack Webhooks', category: 'messaging', provider: 'Slack' },
  { pattern: /(?:^|\.)discord\.com$|(?:^|\.)discordapp\.com$/i, label: 'Discord Webhooks', category: 'messaging', provider: 'Discord' },
  { pattern: /(?:^|\.)telegram\.org$/i, label: 'Telegram Bot API', category: 'messaging', provider: 'Telegram' },
  { pattern: /(?:^|\.)twilio\.com$/i, label: 'Twilio Messaging', category: 'messaging', provider: 'Twilio' },
  { pattern: /fcm\.googleapis\.com$/i, label: 'Firebase Cloud Messaging', category: 'messaging', provider: 'Firebase' },
  { pattern: /(?:^|\.)pusher\.com$/i, label: 'Pusher Realtime', category: 'messaging', provider: 'Pusher' },

  // Managed Databases & Caches (HTTP APIs like Upstash/Supabase/Firebase)
  { pattern: /(?:^|\.)upstash\.io$/i, label: 'Upstash Redis', category: 'cache', provider: 'Upstash' },
  { pattern: /(?:^|\.)supabase\.co$/i, label: 'Supabase API', category: 'database', provider: 'Supabase' },
  { pattern: /(?:^|\.)firebaseio\.com$|firestore\.googleapis\.com$/i, label: 'Firebase Firestore', category: 'database', provider: 'Firebase' },

  // Developer / SaaS APIs
  { pattern: /(?:^|\.)github\.com$/i, label: 'GitHub API', category: 'external_api', provider: 'GitHub' },
  { pattern: /(?:^|\.)vercel\.com$/i, label: 'Vercel API', category: 'external_api', provider: 'Vercel' },
  { pattern: /(?:^|\.)render\.com$/i, label: 'Render API', category: 'external_api', provider: 'Render' },
  { pattern: /(?:^|\.)sentry\.io$/i, label: 'Sentry API', category: 'external_api', provider: 'Sentry' },
  { pattern: /maps\.googleapis\.com$/i, label: 'Google Maps API', category: 'external_api', provider: 'Google Maps' },
  { pattern: /(?:^|\.)algolia\.net$|(?:^|\.)algolianet\.com$/i, label: 'Algolia Search', category: 'external_api', provider: 'Algolia' },
];

function classifyExternalTarget(rawHost: string, port: string, msgSys: string, rpcSys: string): IntegrationMatch | null {
  if (msgSys) {
    const cleanMsg = msgSys.trim();
    return {
      id: `queue:${cleanMsg.toLowerCase()}`,
      label: `${cleanMsg.toUpperCase()} Queue`,
      category: 'queue',
      provider: cleanMsg,
      protocol: cleanMsg,
    };
  }
  if (rpcSys) {
    const cleanRpc = rpcSys.trim();
    const hostPart = rawHost ? ` (${rawHost})` : '';
    return {
      id: `rpc:${(rawHost || cleanRpc).toLowerCase()}`,
      label: `${cleanRpc.toUpperCase()} Service${hostPart}`,
      category: 'external_api',
      provider: cleanRpc,
      protocol: cleanRpc,
    };
  }

  const host = String(rawHost || '').trim().toLowerCase().replace(/:\d+$/, '');
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1') return null;

  for (const item of KNOWN_HOST_INTEGRATIONS) {
    if (item.pattern.test(host)) {
      return {
        id: `ext:${host}`,
        label: item.label,
        category: item.category,
        provider: item.provider,
        protocol: port === '465' || port === '587' || port === '25' ? 'SMTP' : 'HTTPS',
      };
    }
  }

  if (port === '25' || port === '465' || port === '587') {
    return {
      id: `ext:${host}:${port}`,
      label: `SMTP Server (${host})`,
      category: 'email',
      provider: 'SMTP',
      protocol: `SMTP:${port}`,
    };
  }
  if (port === '6379') {
    return {
      id: `cache:${host}`,
      label: `Redis (${host})`,
      category: 'cache',
      provider: 'Redis',
      protocol: 'RESP',
    };
  }
  if (port === '27017') {
    return {
      id: `db:mongodb:${host}`,
      label: 'MongoDB',
      category: 'database',
      provider: 'MongoDB',
      protocol: 'MongoDB',
    };
  }
  if (port === '5672' || port === '5671') {
    return {
      id: `queue:${host}`,
      label: `RabbitMQ (${host})`,
      category: 'queue',
      provider: 'RabbitMQ',
      protocol: 'AMQP',
    };
  }
  if (port === '9092') {
    return {
      id: `queue:${host}`,
      label: `Kafka (${host})`,
      category: 'queue',
      provider: 'Kafka',
      protocol: 'Kafka',
    };
  }

  return {
    id: `ext:${host}`,
    label: host,
    category: 'external_api',
    provider: host,
    protocol: port ? `TCP:${port}` : 'HTTPS',
  };
}

function inferDbProviderLabel(dbSys: string, peerHost: string, dbName: string) {
  const sys = dbSys.toLowerCase();
  const host = (peerHost || '').toLowerCase();
  let provider = dbSys;
  let label = dbSys;

  if (sys === 'postgresql' || sys === 'postgres') {
    if (host.includes('neon.tech')) provider = 'Neon PostgreSQL';
    else if (host.includes('supabase.')) provider = 'Supabase PostgreSQL';
    else if (host.includes('rds.amazonaws.com')) provider = 'AWS RDS PostgreSQL';
    else if (host.includes('render.com')) provider = 'Render PostgreSQL';
    else provider = 'PostgreSQL';
    label = dbName ? `${provider} (${dbName})` : provider;
  } else if (sys === 'redis') {
    provider = host.includes('upstash.io') ? 'Upstash Redis' : 'Redis';
    label = provider;
  } else if (sys === 'mongodb') {
    provider = host.includes('mongodb.net') ? 'MongoDB Atlas' : 'MongoDB';
    label = dbName ? `${provider} (${dbName})` : provider;
  } else if (sys === 'mysql') {
    provider = host.includes('psdb.cloud') ? 'PlanetScale MySQL' : 'MySQL';
    label = dbName ? `${provider} (${dbName})` : provider;
  }
  return { provider, label };
}

function classifyInboundCaller(uaRaw: string, method: string, path: string): { id: string; label: string; category: TopologyServiceCategory } | null {
  const ua = String(uaRaw || '').trim();
  const lUa = ua.toLowerCase();
  if (!ua) return null;
  if (lUa.includes('deployai-monitor')) {
    return { id: 'caller:deployai-monitor', label: 'DeployAI Monitor', category: 'monitor' };
  }
  if (method === 'HEAD' && path === '/' && (lUa === 'node' || lUa.includes('render') || lUa.includes('health'))) {
    return { id: 'caller:platform-probe', label: 'Platform Health Probes', category: 'monitor' };
  }
  if (lUa.includes('slackbot')) {
    return { id: 'caller:slackbot', label: 'Slack Link/Webhook Bot', category: 'external_caller' };
  }
  if (lUa.includes('github-hookshot')) {
    return { id: 'caller:github-webhook', label: 'GitHub Webhooks', category: 'external_caller' };
  }
  if (lUa.includes('stripe')) {
    return { id: 'caller:stripe-webhook', label: 'Stripe Webhooks', category: 'external_caller' };
  }
  if (lUa.includes('discordbot')) {
    return { id: 'caller:discordbot', label: 'Discord Bot', category: 'external_caller' };
  }
  return null;
}

// Filter out TracePilot / Deployra SDK's own telemetry export spans so failed/slow
// exporter retries (e.g. offline tab retries) never pollute user latency or counts.
const SELF_TELEMETRY_FILTER = `
  attributes['http.url'] NOT LIKE '%deployraai%/api/%'
  AND attributes['http.url'] NOT LIKE '%deployraai%/v1/%'
  AND attributes['url.full'] NOT LIKE '%deployraai%/api/%'
  AND attributes['url.full'] NOT LIKE '%deployraai%/v1/%'
  AND attributes['http.url'] NOT LIKE '%/v1/traces%'
  AND attributes['http.url'] NOT LIKE '%/v1/rum%'
  AND attributes['http.url'] NOT LIKE '%/v1/profiles%'
  AND attributes['http.url'] NOT LIKE '%/v1/logs%'
  AND attributes['http.url'] NOT LIKE '%/v1/metrics%'
  AND name != 'web-vitals'
`;

async function computeTopology(projectId: string, log: any) {
  const nodesMap = new Map<string, InternalNode>();
  const opsByNode = new Map<string, TopologyOperationMetric[]>();
  const edges: Array<{
    id: string;
    source: string;
    target: string;
    data: {
      requestCount: number;
      errorCount: number;
      errorRate: number;
      avgLatency: number;
      p95Latency: number;
      edgeKind?: 'runtime' | 'config' | 'monitor';
      badgeText?: string;
    };
  }> = [];

  const ensureNode = (
    id: string,
    type: TopologyServiceCategory = 'service',
    sdkLanguage = ''
  ): InternalNode => {
    const existing = nodesMap.get(id);
    if (existing) {
      if (sdkLanguage && !existing.sdkLanguage) existing.sdkLanguage = sdkLanguage;
      return existing;
    }
    const layer: 'core' | 'integration' | 'monitor' =
      type === 'frontend' || type === 'service' || type === 'database'
        ? 'core'
        : type === 'monitor' || type === 'external_caller'
        ? 'monitor'
        : 'integration';

    const created: InternalNode = {
      id,
      label: id,
      type,
      layer,
      status: 'active',
      discoverySources: new Set(['runtime_trace']),
      sdkLanguage,
      reqCount: 0,
      probeCount: 0,
      errCount: 0,
      avgLatency: 0,
      p50Latency: 0,
      p95Latency: 0,
      details: {},
      topOperations: [],
    };
    nodesMap.set(id, created);
    return created;
  };

  try {
    // Own known service hostnames (inbound http.host / net.host.name) so we don't classify
    // a service's own URL or direct frontend->backend span as a third-party external API.
    const ownHostsQuery = `
      SELECT DISTINCT lower(host_val) AS own_host
      FROM (
        SELECT coalesce(
          nullIf(attributes['net.host.name'], ''),
          nullIf(attributes['server.address'], ''),
          attributes['http.host']
        ) AS host_val
        FROM spans
        WHERE project_id = {projectId: String}
          AND start_time > now() - INTERVAL 24 HOUR
          AND (attributes['net.host.name'] != '' OR attributes['http.route'] != '')
          AND attributes['db.system'] = ''
          AND attributes['db.system.name'] = ''
      )
      WHERE own_host != ''
    `;

    const nodesQuery = `
      SELECT
        svc,
        anyIf(sdk_lang, sdk_lang != '') AS sdk_lang,
        anyIf(own_host, own_host != '') AS own_host,
        count() AS req_count,
        countIf(http_method IN ('HEAD', 'OPTIONS')) AS probe_count,
        avg(duration_ms) AS avg_ms,
        quantile(0.5)(duration_ms) AS p50_ms,
        quantile(0.95)(duration_ms) AS p95_ms,
        sum(if(status_code = 2, 1, 0)) AS err_count
      FROM (
        SELECT
          c.svc AS svc,
          c.sdk_lang AS sdk_lang,
          c.own_host AS own_host,
          c.http_method AS http_method,
          c.duration_ms AS duration_ms,
          c.status_code AS status_code,
          p.span_id AS matched_parent
        FROM (
          SELECT
            span_id,
            parent_span_id,
            coalesce(nullIf(attributes['service.name'], ''), 'service') AS svc,
            attributes['telemetry.sdk.language'] AS sdk_lang,
            coalesce(nullIf(attributes['net.host.name'], ''), '') AS own_host,
            coalesce(nullIf(attributes['db.system'], ''), attributes['db.system.name']) AS db_system,
            coalesce(nullIf(attributes['http.method'], ''), attributes['http.request.method']) AS http_method,
            name,
            duration_ms,
            status_code
          FROM spans
          WHERE project_id = {projectId: String}
            AND start_time > now() - INTERVAL 24 HOUR
            AND ${SELF_TELEMETRY_FILTER}
        ) AS c
        LEFT JOIN (
          SELECT span_id, coalesce(nullIf(attributes['service.name'], ''), 'service') AS svc
          FROM spans
          WHERE project_id = {projectId: String}
            AND start_time > now() - INTERVAL 24 HOUR
            AND attributes['db.system'] = ''
            AND attributes['db.system.name'] = ''
        ) AS p ON c.parent_span_id = p.span_id AND c.svc = p.svc
        WHERE matched_parent = ''
          AND c.db_system = ''
          AND c.name NOT IN ('dns.lookup', 'tcp.connect', 'tls.connect')
      )
      GROUP BY svc
    `;

    const svcEdgesQuery = `
      SELECT
        parent.svc AS source,
        child.svc AS target,
        count() AS req_count,
        sum(if(child.status_code = 2, 1, 0)) AS err_count,
        avg(child.duration_ms) AS avg_ms,
        quantile(0.95)(child.duration_ms) AS p95_ms
      FROM (
        SELECT
          parent_span_id,
          coalesce(nullIf(attributes['service.name'], ''), 'service') AS svc,
          duration_ms,
          status_code
        FROM spans
        WHERE project_id = {projectId: String}
          AND start_time > now() - INTERVAL 24 HOUR
          AND ${SELF_TELEMETRY_FILTER}
          AND attributes['db.system'] = ''
          AND attributes['db.system.name'] = ''
      ) AS child
      INNER JOIN (
        SELECT
          span_id,
          coalesce(nullIf(attributes['service.name'], ''), 'service') AS svc
        FROM spans
        WHERE project_id = {projectId: String}
          AND start_time > now() - INTERVAL 24 HOUR
          AND ${SELF_TELEMETRY_FILTER}
          AND attributes['db.system'] = ''
          AND attributes['db.system.name'] = ''
      ) AS parent ON child.parent_span_id = parent.span_id
      WHERE parent.svc != child.svc
      GROUP BY source, target
    `;

    const dbEdgesQuery = `
      SELECT
        coalesce(nullIf(attributes['service.name'], ''), 'service') AS source,
        coalesce(nullIf(attributes['db.system'], ''), attributes['db.system.name']) AS target,
        anyIf(coalesce(nullIf(attributes['net.peer.name'], ''), nullIf(attributes['server.address'], ''), attributes['db.server.address']), coalesce(nullIf(attributes['net.peer.name'], ''), nullIf(attributes['server.address'], ''), attributes['db.server.address']) != '') AS peer_host,
        anyIf(coalesce(nullIf(attributes['net.peer.port'], ''), attributes['server.port']), coalesce(nullIf(attributes['net.peer.port'], ''), attributes['server.port']) != '') AS peer_port,
        anyIf(coalesce(nullIf(attributes['db.name'], ''), attributes['db.namespace']), coalesce(nullIf(attributes['db.name'], ''), attributes['db.namespace']) != '') AS db_name,
        count() AS req_count,
        sum(if(status_code = 2, 1, 0)) AS err_count,
        avg(duration_ms) AS avg_ms,
        quantile(0.5)(duration_ms) AS p50_ms,
        quantile(0.95)(duration_ms) AS p95_ms
      FROM spans
      WHERE project_id = {projectId: String}
        AND start_time > now() - INTERVAL 24 HOUR
        AND (attributes['db.system'] != '' OR attributes['db.system.name'] != '')
      GROUP BY source, target
    `;

    // Outbound external APIs, webhooks, caches, queues, RPC, SMTP, third-party SaaS across Node/Python/Go/Java/Ruby/PHP/Rust
    const externalCallsQuery = `
      SELECT
        coalesce(nullIf(attributes['service.name'], ''), 'service') AS source,
        lower(coalesce(
          nullIf(attributes['peer.service'], ''),
          nullIf(attributes['net.peer.name'], ''),
          if(attributes['net.host.name'] = '' AND attributes['http.route'] = '', attributes['server.address'], ''),
          if(attributes['net.host.name'] = '', attributes['http.host'], ''),
          if(startsWith(coalesce(nullIf(attributes['http.url'], ''), attributes['url.full']), 'http'),
             replaceRegexpOne(coalesce(nullIf(attributes['http.url'], ''), attributes['url.full']), '^https?://([^/:?#]+).*$', '\\1'),
             ''
          )
        )) AS target_host,
        coalesce(nullIf(attributes['net.peer.port'], ''), attributes['server.port']) AS target_port,
        attributes['messaging.system'] AS msg_sys,
        attributes['rpc.system'] AS rpc_sys,
        count() AS req_count,
        sum(if(status_code = 2, 1, 0)) AS err_count,
        avg(duration_ms) AS avg_ms,
        quantile(0.5)(duration_ms) AS p50_ms,
        quantile(0.95)(duration_ms) AS p95_ms,
        groupUniqArray(5)(replaceRegexpOne(coalesce(nullIf(attributes['http.url'], ''), attributes['url.full'], name), '\\?.*$', '')) AS sample_urls
      FROM spans
      WHERE project_id = {projectId: String}
        AND start_time > now() - INTERVAL 24 HOUR
        AND attributes['db.system'] = ''
        AND attributes['db.system.name'] = ''
        AND name NOT IN ('dns.lookup', 'tcp.connect', 'tls.connect')
        AND attributes['net.peer.port'] NOT IN ('5432', '3306', '27017', '6379')
        AND ${SELF_TELEMETRY_FILTER}
        AND (
          attributes['messaging.system'] != ''
          OR attributes['rpc.system'] != ''
          OR attributes['peer.service'] != ''
          OR (attributes['server.address'] != '' AND attributes['net.host.name'] = '' AND attributes['http.route'] = '')
          OR (attributes['net.peer.name'] != '' AND attributes['net.host.name'] = '')
          OR (attributes['net.host.name'] = '' AND (attributes['http.host'] != '' OR startsWith(coalesce(nullIf(attributes['http.url'], ''), attributes['url.full']), 'http')))
        )
      GROUP BY source, target_host, target_port, msg_sys, rpc_sys
      LIMIT 100
    `;

    // Inbound automated callers (Uptime Monitors, Health Probes, Webhook Bots)
    const inboundCallersQuery = `
      SELECT
        coalesce(nullIf(attributes['service.name'], ''), 'service') AS target_svc,
        attributes['http.user_agent'] AS ua,
        coalesce(nullIf(attributes['http.method'], ''), attributes['http.request.method']) AS http_method,
        coalesce(nullIf(attributes['http.route'], ''), nullIf(attributes['http.target'], ''), '/') AS req_path,
        count() AS req_count,
        sum(if(status_code = 2, 1, 0)) AS err_count,
        avg(duration_ms) AS avg_ms,
        quantile(0.95)(duration_ms) AS p95_ms
      FROM spans
      WHERE project_id = {projectId: String}
        AND start_time > now() - INTERVAL 24 HOUR
        AND attributes['db.system'] = ''
        AND attributes['net.host.name'] != ''
        AND attributes['http.user_agent'] != ''
      GROUP BY target_svc, ua, http_method, req_path
      ORDER BY req_count DESC
      LIMIT 80
    `;

    const topOpsQuery = `
      SELECT node_id, op, req_count, avg_ms, p95_ms, err_count FROM (
        SELECT
          svc AS node_id,
          if(http_method != '' AND op_path != '' AND NOT startsWith(op_path, http_method), concat(http_method, ' ', op_path), coalesce(nullIf(op_path, ''), name)) AS op,
          count() AS req_count,
          avg(duration_ms) AS avg_ms,
          quantile(0.95)(duration_ms) AS p95_ms,
          sum(if(status_code = 2, 1, 0)) AS err_count
        FROM (
          SELECT
            c.svc AS svc,
            c.http_method AS http_method,
            replaceRegexpOne(
              coalesce(
                nullIf(c.http_route, ''),
                nullIf(c.http_target, ''),
                replaceRegexpOne(coalesce(nullIf(c.http_url, ''), c.name), '^https?://[^/]+', '')
              ),
              '\\?.*$',
              ''
            ) AS op_path,
            c.name AS name,
            c.duration_ms AS duration_ms,
            c.status_code AS status_code,
            p.span_id AS matched_parent
          FROM (
            SELECT
              span_id,
              parent_span_id,
              coalesce(nullIf(attributes['service.name'], ''), 'service') AS svc,
              attributes['db.system'] AS db_system,
              coalesce(nullIf(attributes['http.method'], ''), attributes['http.request.method']) AS http_method,
              attributes['http.route'] AS http_route,
              coalesce(nullIf(attributes['http.target'], ''), attributes['url.path']) AS http_target,
              coalesce(nullIf(attributes['http.url'], ''), attributes['url.full']) AS http_url,
              name,
              duration_ms,
              status_code
            FROM spans
            WHERE project_id = {projectId: String}
              AND start_time > now() - INTERVAL 24 HOUR
              AND ${SELF_TELEMETRY_FILTER}
          ) AS c
          LEFT JOIN (
            SELECT span_id, coalesce(nullIf(attributes['service.name'], ''), 'service') AS svc
            FROM spans
            WHERE project_id = {projectId: String}
              AND start_time > now() - INTERVAL 24 HOUR
              AND attributes['db.system'] = ''
          ) AS p ON c.parent_span_id = p.span_id AND c.svc = p.svc
          WHERE matched_parent = ''
            AND c.db_system = ''
            AND c.name NOT IN ('dns.lookup', 'tcp.connect', 'tls.connect')
        )
        GROUP BY node_id, op
        UNION ALL
        SELECT
          attributes['db.system'] AS node_id,
          name AS op,
          count() AS req_count,
          avg(duration_ms) AS avg_ms,
          quantile(0.95)(duration_ms) AS p95_ms,
          sum(if(status_code = 2, 1, 0)) AS err_count
        FROM spans
        WHERE project_id = {projectId: String}
          AND start_time > now() - INTERVAL 24 HOUR
          AND attributes['db.system'] != ''
        GROUP BY node_id, op
      )
      ORDER BY req_count DESC
      LIMIT 80
    `;

    const queryRows = async (q: string): Promise<any[]> => {
      try {
        const res = await clickhouse.query({
          query: q,
          query_params: { projectId },
          format: 'JSONEachRow',
        });
        return (await res.json()) as any[];
      } catch (err: any) {
        log.warn({ err: err?.message }, 'Topology sub-query failed');
        return [];
      }
    };

    const [ownHostRows, nodeRows, svcEdgeRows, dbEdgeRows, externalRows, inboundRows, topOpRows] =
      await Promise.all([
        queryRows(ownHostsQuery),
        queryRows(nodesQuery),
        queryRows(svcEdgesQuery),
        queryRows(dbEdgesQuery),
        queryRows(externalCallsQuery),
        queryRows(inboundCallersQuery),
        queryRows(topOpsQuery),
      ]);

    const ownHosts = new Set<string>(
      (ownHostRows || []).map((r: any) => String(r.own_host || '').toLowerCase()).filter(Boolean)
    );

    for (const row of topOpRows) {
      const nodeId = String(row.node_id || '');
      if (!nodeId) continue;
      const list = opsByNode.get(nodeId) || [];
      if (list.length < 10) {
        list.push({
          operation: String(row.op || 'operation'),
          requestCount: Number(row.req_count || 0),
          avgLatency: Number(row.avg_ms || 0),
          p95Latency: Number(row.p95_ms || 0),
          errorCount: Number(row.err_count || 0),
        });
        opsByNode.set(nodeId, list);
      }
    }

    for (const row of nodeRows) {
      const svcId = String(row.svc || 'service');
      const sdkLang = String(row.sdk_lang || '');
      const inferredType: TopologyServiceCategory =
        sdkLang === 'webjs' || sdkLang === 'browser' ? 'frontend' : 'service';
      const node = ensureNode(svcId, inferredType, sdkLang);
      node.type = inferredType;
      node.layer = 'core';
      node.reqCount = Number(row.req_count || 0);
      node.probeCount = Number(row.probe_count || 0);
      node.errCount = Number(row.err_count || 0);
      node.avgLatency = Number(row.avg_ms || 0);
      node.p50Latency = Number(row.p50_ms || 0);
      node.p95Latency = Number(row.p95_ms || 0);
      if (row.own_host) {
        node.details.host = String(row.own_host);
      }
    }

    for (const row of svcEdgeRows) {
      const sourceId = String(row.source || '');
      const targetId = String(row.target || '');
      if (!sourceId || !targetId) continue;
      ensureNode(sourceId, 'service');
      ensureNode(targetId, 'service');
      const reqCount = Number(row.req_count || 0);
      const errCount = Number(row.err_count || 0);
      edges.push({
        id: `${sourceId}->${targetId}`,
        source: sourceId,
        target: targetId,
        data: {
          requestCount: reqCount,
          errorCount: errCount,
          errorRate: reqCount > 0 ? errCount / reqCount : 0,
          avgLatency: Number(row.avg_ms || 0),
          p95Latency: Number(row.p95_ms || 0),
          edgeKind: 'runtime',
        },
      });
    }

    // Aggregate per database across possible calling services, enriched with host/port/dbName
    const dbTotals = new Map<
      string,
      {
        reqCount: number;
        errCount: number;
        weightedAvgSum: number;
        maxP95: number;
        p50Sum: number;
        peerHost: string;
        peerPort: string;
        dbName: string;
      }
    >();

    for (const row of dbEdgeRows) {
      const sourceId = String(row.source || '');
      const targetId = String(row.target || '');
      if (!sourceId || !targetId) continue;
      ensureNode(sourceId, 'service');
      const reqCount = Number(row.req_count || 0);
      const errCount = Number(row.err_count || 0);
      const avgMs = Number(row.avg_ms || 0);
      const p50Ms = Number(row.p50_ms || 0);
      const p95Ms = Number(row.p95_ms || 0);
      const peerHost = String(row.peer_host || '');
      const peerPort = String(row.peer_port || '');
      const dbName = String(row.db_name || '');

      const prev = dbTotals.get(targetId) || {
        reqCount: 0,
        errCount: 0,
        weightedAvgSum: 0,
        maxP95: 0,
        p50Sum: 0,
        peerHost,
        peerPort,
        dbName,
      };
      prev.reqCount += reqCount;
      prev.errCount += errCount;
      prev.weightedAvgSum += reqCount * avgMs;
      prev.p50Sum += reqCount * p50Ms;
      prev.maxP95 = Math.max(prev.maxP95, p95Ms);
      if (peerHost && !prev.peerHost) prev.peerHost = peerHost;
      if (peerPort && !prev.peerPort) prev.peerPort = peerPort;
      if (dbName && !prev.dbName) prev.dbName = dbName;
      dbTotals.set(targetId, prev);

      edges.push({
        id: `${sourceId}->${targetId}`,
        source: sourceId,
        target: targetId,
        data: {
          requestCount: reqCount,
          errorCount: errCount,
          errorRate: reqCount > 0 ? errCount / reqCount : 0,
          avgLatency: avgMs,
          p95Latency: p95Ms,
          edgeKind: 'runtime',
        },
      });
    }

    for (const [dbId, totals] of dbTotals.entries()) {
      const dbNode = ensureNode(dbId, 'database', dbId);
      const { provider, label } = inferDbProviderLabel(dbId, totals.peerHost, totals.dbName);
      dbNode.type = 'database';
      dbNode.layer = 'core';
      dbNode.label = label;
      dbNode.sdkLanguage = dbId;
      dbNode.reqCount = totals.reqCount;
      dbNode.errCount = totals.errCount;
      dbNode.avgLatency = totals.reqCount > 0 ? totals.weightedAvgSum / totals.reqCount : 0;
      dbNode.p50Latency = totals.reqCount > 0 ? totals.p50Sum / totals.reqCount : 0;
      dbNode.p95Latency = totals.maxP95;
      dbNode.details = {
        ...dbNode.details,
        provider,
        host: totals.peerHost || undefined,
        port: totals.peerPort || undefined,
        dbName: totals.dbName || undefined,
        protocol: dbId.toUpperCase(),
      };
    }

    // Outbound third-party APIs / queues / SMTP / caches discovered from spans
    const edgeDedupe = new Set(edges.map((e) => e.id));
    for (const row of externalRows) {
      const sourceId = String(row.source || '');
      const targetHost = String(row.target_host || '').toLowerCase();
      const targetPort = String(row.target_port || '');
      const msgSys = String(row.msg_sys || '');
      const rpcSys = String(row.rpc_sys || '');
      if (!sourceId || (!targetHost && !msgSys && !rpcSys)) continue;
      // Skip calls pointing to own services (already covered by cross-service edges)
      if (targetHost && ownHosts.has(targetHost)) continue;

      const matched = classifyExternalTarget(targetHost, targetPort, msgSys, rpcSys);
      if (!matched) continue;

      const extNode = ensureNode(matched.id, matched.category, matched.protocol || 'HTTPS');
      extNode.label = matched.label;
      extNode.type = matched.category;
      extNode.layer = matched.category === 'database' ? 'core' : 'integration';
      const reqCount = Number(row.req_count || 0);
      const errCount = Number(row.err_count || 0);
      const avgMs = Number(row.avg_ms || 0);
      const p50Ms = Number(row.p50_ms || 0);
      const p95Ms = Number(row.p95_ms || 0);

      const prevReqs = extNode.reqCount;
      const totalReqs = prevReqs + reqCount;
      extNode.avgLatency = totalReqs > 0 ? (extNode.avgLatency * prevReqs + avgMs * reqCount) / totalReqs : avgMs;
      extNode.p50Latency = totalReqs > 0 ? (extNode.p50Latency * prevReqs + p50Ms * reqCount) / totalReqs : p50Ms;
      extNode.p95Latency = Math.max(extNode.p95Latency, p95Ms);
      extNode.reqCount = totalReqs;
      extNode.errCount += errCount;
      extNode.details = {
        ...extNode.details,
        provider: matched.provider,
        host: targetHost || extNode.details.host,
        port: targetPort || extNode.details.port,
        protocol: matched.protocol || extNode.details.protocol,
        endpoints: Array.from(
          new Set([
            ...(extNode.details.endpoints || []),
            ...((row.sample_urls as string[]) || []).filter(Boolean),
          ])
        ).slice(0, 8),
      };

      const edgeId = `${sourceId}->${matched.id}`;
      if (!edgeDedupe.has(edgeId)) {
        edgeDedupe.add(edgeId);
        edges.push({
          id: edgeId,
          source: sourceId,
          target: matched.id,
          data: {
            requestCount: reqCount,
            errorCount: errCount,
            errorRate: reqCount > 0 ? errCount / reqCount : 0,
            avgLatency: avgMs,
            p95Latency: p95Ms,
            edgeKind: 'runtime',
          },
        });
      }
    }

    // Inbound monitors / automated health probes / bots calling services
    const callerAgg = new Map<
      string,
      {
        id: string;
        label: string;
        category: TopologyServiceCategory;
        targetSvc: string;
        reqCount: number;
        errCount: number;
        weightedLatency: number;
        maxP95: number;
        ops: Map<string, { req: number; errs: number; latSum: number; maxP95: number }>;
      }
    >();

    for (const row of inboundRows) {
      const targetSvc = String(row.target_svc || '');
      const caller = classifyInboundCaller(row.ua, row.http_method, row.req_path);
      if (!targetSvc || !caller) continue;
      if (!nodesMap.has(targetSvc)) continue;

      const key = `${caller.id}::${targetSvc}`;
      const agg = callerAgg.get(key) || {
        id: caller.id,
        label: caller.label,
        category: caller.category,
        targetSvc,
        reqCount: 0,
        errCount: 0,
        weightedLatency: 0,
        maxP95: 0,
        ops: new Map(),
      };
      const reqCount = Number(row.req_count || 0);
      const errCount = Number(row.err_count || 0);
      const avgMs = Number(row.avg_ms || 0);
      const p95Ms = Number(row.p95_ms || 0);

      agg.reqCount += reqCount;
      agg.errCount += errCount;
      agg.weightedLatency += reqCount * avgMs;
      agg.maxP95 = Math.max(agg.maxP95, p95Ms);

      const opKey = `${row.http_method || 'GET'} ${row.req_path || '/'}`;
      const prevOp = agg.ops.get(opKey) || { req: 0, errs: 0, latSum: 0, maxP95: 0 };
      prevOp.req += reqCount;
      prevOp.errs += errCount;
      prevOp.latSum += reqCount * avgMs;
      prevOp.maxP95 = Math.max(prevOp.maxP95, p95Ms);
      agg.ops.set(opKey, prevOp);

      callerAgg.set(key, agg);
    }

    for (const agg of callerAgg.values()) {
      const cNode = ensureNode(agg.id, agg.category, 'inbound');
      cNode.label = agg.label;
      cNode.type = agg.category;
      cNode.layer = 'monitor';
      const avgMs = agg.reqCount > 0 ? agg.weightedLatency / agg.reqCount : 0;
      cNode.reqCount += agg.reqCount;
      cNode.errCount += agg.errCount;
      cNode.avgLatency = avgMs;
      cNode.p95Latency = Math.max(cNode.p95Latency, agg.maxP95);
      cNode.details = {
        ...cNode.details,
        provider: agg.label,
        endpoints: Array.from(agg.ops.keys()).slice(0, 6),
      };

      const existingOps = opsByNode.get(agg.id) || [];
      for (const [opName, stat] of agg.ops.entries()) {
        existingOps.push({
          operation: opName,
          requestCount: stat.req,
          avgLatency: stat.req > 0 ? stat.latSum / stat.req : 0,
          p95Latency: stat.maxP95,
          errorCount: stat.errs,
        });
      }
      opsByNode.set(agg.id, existingOps.sort((a, b) => b.requestCount - a.requestCount).slice(0, 8));

      const edgeId = `${agg.id}->${agg.targetSvc}`;
      if (!edgeDedupe.has(edgeId)) {
        edgeDedupe.add(edgeId);
        edges.push({
          id: edgeId,
          source: agg.id,
          target: agg.targetSvc,
          data: {
            requestCount: agg.reqCount,
            errorCount: agg.errCount,
            errorRate: agg.reqCount > 0 ? agg.errCount / agg.reqCount : 0,
            avgLatency: avgMs,
            p95Latency: agg.maxP95,
            edgeKind: 'monitor',
            badgeText: `${agg.reqCount.toLocaleString()} probes`,
          },
        });
      }
    }
  } catch (spansErr: any) {
    log.warn({ err: spansErr?.message }, 'Topology spans query skipped/failed');
  }

  // Fallback for frontend SPAs that only emit Postgres rum_events (only if no frontend trace node exists yet)
  const hasFrontendNode = Array.from(nodesMap.values()).some((n) => n.type === 'frontend');
  if (!hasFrontendNode) {
    try {
      const [projRes, rumRes] = await Promise.all([
        db.query('SELECT name FROM projects WHERE id::text = $1 LIMIT 1', [projectId]),
        db.query(
          "SELECT COUNT(*)::int AS cnt, COALESCE(SUM(error_count), 0)::int AS errs FROM rum_events WHERE project_id = $1 AND timestamp > NOW() - INTERVAL '24 hours'",
          [projectId]
        ),
      ]);
      const rumCnt = Number(rumRes.rows?.[0]?.cnt || 0);
      const rumErrs = Number(rumRes.rows?.[0]?.errs || 0);
      if (rumCnt > 0) {
        const frontendLabel = projRes.rows?.[0]?.name
          ? `${projRes.rows[0].name} (Browser SPA)`
          : 'Browser SPA';
        const feNode = ensureNode(frontendLabel, 'frontend', 'rum');
        feNode.reqCount = rumCnt;
        feNode.errCount = rumErrs;
        for (const [nodeId, nodeVal] of nodesMap.entries()) {
          if (nodeVal.type === 'service' && nodeId !== frontendLabel) {
            edges.push({
              id: `${frontendLabel}->${nodeId}`,
              source: frontendLabel,
              target: nodeId,
              data: {
                requestCount: nodeVal.reqCount,
                errorCount: nodeVal.errCount,
                errorRate: nodeVal.reqCount > 0 ? nodeVal.errCount / nodeVal.reqCount : 0,
                avgLatency: nodeVal.avgLatency,
                p95Latency: nodeVal.p95Latency,
                edgeKind: 'runtime',
              },
            });
          }
        }
      }
    } catch (pgErr: any) {
      log.warn({ err: pgErr?.message }, 'Topology Postgres RUM fallback failed');
    }
  }

  const nodes = Array.from(nodesMap.values()).map((n) => ({
    id: n.id,
    type: 'serviceNode',
    data: {
      label: n.label,
      serviceType: n.type,
      layer: n.layer,
      status: n.status,
      discoverySources: Array.from(n.discoverySources),
      sdkLanguage: n.sdkLanguage,
      errorCount: n.errCount,
      errorRate: n.reqCount > 0 ? n.errCount / n.reqCount : 0,
      avgLatency: n.avgLatency,
      p50Latency: n.p50Latency,
      p95Latency: n.p95Latency,
      requestCount: n.reqCount,
      probeCount: n.probeCount,
      details: n.details,
      topOperations: opsByNode.get(n.id) || [],
    },
  }));

  return {
    nodes,
    edges,
    meta: {
      windowHours: 24,
      generatedAt: new Date().toISOString(),
      source: 'spans',
    },
  };
}

export const topologyRouter: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth);

  app.get('/', async (req, reply) => {
    const { projectId, refresh } = req.query as { projectId: string; refresh?: string };

    if (!projectId) {
      return reply.status(400).send({ error: 'Missing projectId' });
    }

    try {
      const cached = topologyCache.get(projectId);
      if (refresh !== '1' && cached && cached.expiresAt > Date.now()) {
        return cached.data;
      }

      if (pendingTopologyRequests.has(projectId)) {
        return await pendingTopologyRequests.get(projectId)!;
      }

      const promise = computeTopology(projectId, req.log)
        .then((data) => {
          if (topologyCache.size >= 500) {
            const oldest = topologyCache.keys().next().value;
            if (oldest) topologyCache.delete(oldest);
          }
          topologyCache.set(projectId, { data, expiresAt: Date.now() + TOPOLOGY_CACHE_TTL_MS });
          pendingTopologyRequests.delete(projectId);
          return data;
        })
        .catch((err) => {
          pendingTopologyRequests.delete(projectId);
          throw err;
        });

      pendingTopologyRequests.set(projectId, promise);
      return await promise;
    } catch (err) {
      console.error('TOPOLOGY ERROR', err);
      req.log.error({ err }, 'Failed to generate topology');
      return reply.status(500).send({ error: 'Failed to generate topology' });
    }
  });
};
