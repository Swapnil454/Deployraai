import 'dotenv/config';
import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import cors from '@fastify/cors';
import { metricsRouter } from './routes/metrics.js';
import { customQueriesRouter } from './routes/custom-queries.js';
import { logsRouter } from './routes/logs.js';
import { tracesRouter } from './routes/traces.js';
import { tracesStreamRouter } from './routes/traces-stream.js';
import { tracesHistogramRouter } from './routes/traces-histogram.js';
import { tracesAnalysisRouter } from './routes/traces-analysis.js';
import { tracesRumRouter } from './routes/traces-rum.js';
import { logsStreamRouter } from './routes/logs-stream.js';
import { publicStatusRouter } from './routes/status.js';
import { sloRouter } from './routes/slo.js';
import { billingRouter } from './routes/billing.js';
import { topologyRouter } from './routes/topology.js';
import { customDashboardsRouter } from './routes/custom-dashboards.js';
import { profilesRouter } from './routes/profiles.js';
import { issuesRouter } from './routes/issues.js';
import { infrastructureRouter } from './routes/infrastructure.js';
import { sdkUsageRouter } from './routes/sdk-usage.js';
import { speedInsightsRouter } from './routes/speed-insights.js';
import { firewallAnalyticsRouter } from './routes/firewall.js';

const app = Fastify({
  logger: true,
  bodyLimit: 10 * 1024 * 1024, // 10MB
  trustProxy: true
});

app.register(cors, {
  origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
  credentials: true
});

app.register(rateLimit, {
  max: 60,
  timeWindow: '1 minute',
  keyGenerator: (req) => {
    return req.ip; // Analytics API rate limit per IP
  }
});

// Routes
app.register(metricsRouter, { prefix: '/metrics' });
app.register(customQueriesRouter, { prefix: '/metrics' });
app.register(logsRouter, { prefix: '/logs' });
app.register(tracesRouter, { prefix: '/traces' });
app.register(tracesStreamRouter, { prefix: '/traces' });
app.register(tracesHistogramRouter, { prefix: '/traces' });
app.register(tracesAnalysisRouter, { prefix: '/analysis' });
app.register(tracesRumRouter, { prefix: '/rum' });
app.register(logsStreamRouter, { prefix: '/logs' });
app.register(publicStatusRouter, { prefix: '/public' });
app.register(sloRouter, { prefix: '/slo' });
app.register(billingRouter, { prefix: '/billing' });
app.register(topologyRouter, { prefix: '/topology' });
app.register(customDashboardsRouter, { prefix: '/custom-dashboards' });
app.register(profilesRouter, { prefix: '/profiles' });
app.register(issuesRouter, { prefix: '/issues' });
app.register(infrastructureRouter, { prefix: '/infrastructure' });
app.register(sdkUsageRouter, { prefix: '/sdk-usage' });
app.register(speedInsightsRouter, { prefix: '/speed-insights' });
app.register(firewallAnalyticsRouter, { prefix: '/firewall' });

import { clickhouse as analyticsClickhouse } from './clickhouse.js';

app.get('/health', { config: { rateLimit: false } }, async () => ({ status: 'ok', service: 'analytics-api', uptime: process.uptime(), ts: Date.now() }));
app.get('/health-1', { config: { rateLimit: false } }, async () => ({ status: 'ok', service: 'analytics-api', endpoint: 'health-1', uptime: process.uptime(), ts: Date.now() }));
app.get('/health-2', { config: { rateLimit: false } }, async (_req, reply) => {
  reply.header('Cache-Control', 'no-store');
  const started = Date.now();
  let host: string | null = null;
  try { if (process.env.CLICKHOUSE_URL) host = new URL(process.env.CLICKHOUSE_URL).origin; } catch {}
  let chStatus: { ok: boolean; latencyMs: number; host: string | null; database: string; error?: string };
  try {
    await analyticsClickhouse.query({ query: 'SELECT 1', format: 'JSONEachRow' });
    chStatus = { ok: true, latencyMs: Date.now() - started, host, database: process.env.CLICKHOUSE_DB || 'default' };
  } catch (err: any) {
    chStatus = { ok: false, latencyMs: Date.now() - started, host, database: process.env.CLICKHOUSE_DB || 'default', error: err?.message || 'ClickHouse unreachable' };
  }
  return { status: 'ok', service: 'analytics-api', endpoint: 'health-2', uptime: process.uptime(), ts: Date.now(), clickhouse: chStatus };
});
app.get('/health-3', { config: { rateLimit: false } }, async () => ({ status: 'ok', ts: Date.now() }));

const start = async () => {
  try {
    // Port 4318 for analytics API, separate from 4317 ingestor
    const port = process.env.PORT ? parseInt(process.env.PORT) : 4318;
    await app.listen({ port, host: '0.0.0.0' });
    console.log(`Analytics Query API running on port ${port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();