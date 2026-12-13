import Fastify from 'fastify';
import { createGunzip } from 'node:zlib';

try {
  (process as any).loadEnvFile?.();
} catch {}
import rateLimit from '@fastify/rate-limit';
import cors from '@fastify/cors';
// import { redis } from './redis.js';
import { tracesRouter } from './routes/traces.js';
import { logsRouter } from './routes/logs.js';
import { edgeSpansRouter } from './routes/edge-spans.js';
import { adminRouter } from './routes/admin.js';
import { rumRouter } from './routes/rum.js';
import { profilesRouter } from './routes/profiles.js';
import { metricsRouter } from './routes/metrics.js';
import { vitalsRouter } from './routes/vitals.js';
import { firewallRouter } from './routes/firewall.js';

const app = Fastify({
  logger: true,
  // Trust X-Forwarded-For — ingestor is behind a load balancer
  trustProxy: true,
});

app.register(cors, {
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-rum-key', 'x-tracepilot-project-id', 'x-yourplatform-project', 'x-yourplatform-deploy', 'x-deploy-id', 'x-project-id', 'x-service-name', 'x-profile-type', 'traceparent', 'tracestate', 'baggage'],
  maxAge: 86400,
});

// Decompress gzip OTLP payloads sent by Go / Python OpenTelemetry exporters
app.addHook('preParsing', async (req, _reply, payload) => {
  const encoding = req.headers['content-encoding'];
  if (encoding && String(encoding).toLowerCase().includes('gzip')) {
    return payload.pipe(createGunzip());
  }
  return payload;
});

// Global content type parser for profiling binary data
app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (req, body, done) => {
  done(null, body);
});
app.addContentTypeParser('application/x-protobuf', { parseAs: 'buffer' }, (req, body, done) => {
  done(null, body);
});


app.register(rateLimit, {
  // We use an in-memory LRU cache because Redis is disabled.
  // To prevent memory leaks (OOM) via attackers generating infinite unique keys:
  // 1. We strictly bind the rate limit key to the requester's IP.
  // 2. We cap the maximum number of keys stored in memory (cache).
  max: 5000, // 5000 requests per minute to support NAT'd microservices
  timeWindow: '1 minute',
  cache: 5000, // Hard limit of 5000 keys in memory to prevent Heap OOM
  keyGenerator: (req) => {
    const rumKey = req.headers['x-rum-key'] ? String(req.headers['x-rum-key']).slice(0, 50) : '';
    const projectId = (req as any).auth?.projectId ? String((req as any).auth.projectId) : '';
    
    // Always prefix with the requester's IP so an attacker from a single IP 
    // cannot bypass limits by simply rotating 'x-rum-key' headers.
    return `${req.ip}:${rumKey}:${projectId}`;
  }
});

// Routes
app.register(tracesRouter, { prefix: '/v1/traces' });
app.register(logsRouter, { prefix: '/logs' });
app.register(edgeSpansRouter, { prefix: '/v1/edge-spans' });
app.register(rumRouter, { prefix: '/v1/rum' });
app.register(adminRouter, { prefix: '/admin' });
app.register(profilesRouter, { prefix: '/v1/profiles' });
app.register(metricsRouter, { prefix: '/v1/metrics' });
app.register(vitalsRouter, { prefix: '/v1/vitals' });
app.register(firewallRouter, { prefix: '/v1/firewall' });

import { sourcemapsRouter } from './routes/sourcemaps.js';
app.register(sourcemapsRouter, { prefix: '/v1/sourcemaps' });

import { clickhouse as ingestorClickhouse } from './clickhouse.js';

// Health check — used by load balancer
app.get('/health', { config: { rateLimit: false } }, async () => ({ status: 'ok', service: 'ingestor', uptime: process.uptime(), ts: Date.now() }));
app.get('/health-1', { config: { rateLimit: false } }, async () => ({ status: 'ok', service: 'ingestor', endpoint: 'health-1', uptime: process.uptime(), ts: Date.now() }));
app.get('/health-2', { config: { rateLimit: false } }, async (_req, reply) => {
  reply.header('Cache-Control', 'no-store');
  const started = Date.now();
  let host: string | null = null;
  try { if (process.env.CLICKHOUSE_URL) host = new URL(process.env.CLICKHOUSE_URL).origin; } catch {}
  let chStatus: { ok: boolean; latencyMs: number; host: string | null; database: string; error?: string };
  try {
    await ingestorClickhouse.query({ query: 'SELECT 1', format: 'JSONEachRow' });
    chStatus = { ok: true, latencyMs: Date.now() - started, host, database: process.env.CLICKHOUSE_DB || 'default' };
  } catch (err: any) {
    chStatus = { ok: false, latencyMs: Date.now() - started, host, database: process.env.CLICKHOUSE_DB || 'default', error: err?.message || 'ClickHouse unreachable' };
  }
  return { status: 'ok', service: 'ingestor', endpoint: 'health-2', uptime: process.uptime(), ts: Date.now(), clickhouse: chStatus };
});
app.get('/health-3', { config: { rateLimit: false } }, async () => ({ status: 'ok', ts: Date.now() }));

// Expose internal telemetry metrics (connection pools, queue depth)
app.get('/metrics', async () => {
  return {
    postgres_pool: {
      total_connections: db.totalCount,
      idle_connections: db.idleCount,
      waiting_clients: db.waitingCount
    }
  };
});

import { db, initDb } from './db.js';
import { renderPollerRegistry } from './pollers/render-poller.js';

import { usagePoller } from './pollers/usage-poller.js';
import { runRetentionPoller } from './pollers/retention-poller.js';
import { topologyPoller } from './pollers/topology-poller.js';

async function restoreRenderPollers() {
  // ...
  
  usagePoller.start();
  topologyPoller.start();

  // Run retention poller immediately, then every hour
  runRetentionPoller();
  setInterval(runRetentionPoller, 60 * 60 * 1000);
}

const start = async () => {
  try {
    console.log('Running database migrations...');
    await initDb();
    
    const port = process.env.PORT ? parseInt(process.env.PORT) : 4317;
    await app.listen({ port, host: '0.0.0.0' });
    console.log(`Ingestor running on port ${port}`);
    await restoreRenderPollers();
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
