import { FastifyPluginAsync } from 'fastify';
import { clickhouse } from '../clickhouse.js';
import { requireAuth } from '../middleware/auth.js';

/**
 * SDK-Based Usage Fallback Route
 *
 * When hosting platforms (like Render's free tier) don't provide CPU/Request
 * metrics via their API, this route queries ClickHouse directly using:
 *  - `infrastructure_metrics` table: populated by @opentelemetry/host-metrics
 *    (which the tracepilot SDK starts automatically via HostMetrics)
 *  - `spans` table: populated by OTel auto-instrumentation for HTTP requests
 *
 * The data shape mirrors the Render API response format so the frontend
 * doesn't need any changes — both sources feed the same parseTimeSeries().
 */
export const sdkUsageRouter: FastifyPluginAsync = async (app) => {
  // Accept either a valid user session (from browser) OR an internal server-to-server secret
  app.addHook('preHandler', async (req, reply) => {
    const internalSecret = (req.headers as any)['x-internal-secret'];
    if (internalSecret && internalSecret === (process.env.INTERNAL_API_SECRET || 'deployra-internal')) {
      return; // Internal call from DeployraAI server — skip user auth
    }
    // Otherwise fall through to normal user auth
    return requireAuth(req, reply);
  });

  app.get('/', async (req, reply) => {
    const query = req.query as any;
    const { projectId, range = 'current' } = query;

    if (!projectId) {
      return reply.code(400).send({ error: 'projectId is required' });
    }

    // Build time range in UTC to match ClickHouse toStartOfDay() buckets
    const now = new Date();
    let startDate: Date;
    if (range === '7d') {
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (range === '30d') {
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else {
      // current billing cycle — UTC start of current month
      startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    }

    const startMs = startDate.getTime();
    const endMs = now.getTime();

    try {
      // 1. CPU Usage — prefer 1-minute rollup table (30-day TTL) aggregated hourly for full history,
      //    falling back to raw infrastructure_metrics (7-day TTL) if rollup has no rows yet.
      const cpuRollupQuery = `
        SELECT
          toStartOfHour(minute) as hour,
          avgMerge(avg_value) as avg_cpu_utilization
        FROM infrastructure_metrics_1m
        WHERE project_id = {projectId:String}
          AND minute >= toDateTime({start:UInt64}/1000)
          AND minute <= toDateTime({end:UInt64}/1000)
          AND metric_name = 'system.cpu.utilization'
        GROUP BY hour
        ORDER BY hour ASC
      `;

      const cpuRawQuery = `
        SELECT
          toStartOfHour(timestamp) as hour,
          avg(value) as avg_cpu_utilization
        FROM infrastructure_metrics
        WHERE project_id = {projectId:String}
          AND timestamp >= toDateTime64({start:UInt64}/1000, 3)
          AND timestamp <= toDateTime64({end:UInt64}/1000, 3)
          AND metric_name = 'system.cpu.utilization'
        GROUP BY hour
        ORDER BY hour ASC
      `;

      // 2. HTTP Requests — count SERVER spans hourly, supporting both legacy & current OTel HTTP attributes
      const requestsQuery = `
        SELECT
          toStartOfHour(start_time) as hour,
          count() as request_count
        FROM spans
        WHERE project_id = {projectId:String}
          AND start_time >= toDateTime64({start:UInt64}/1000, 3)
          AND start_time <= toDateTime64({end:UInt64}/1000, 3)
          AND (mapContains(attributes, 'http.method') OR mapContains(attributes, 'http.request.method'))
        GROUP BY hour
        ORDER BY hour ASC
      `;

      const [cpuRollupRes, requestsResult] = await Promise.all([
        clickhouse.query({
          query: cpuRollupQuery,
          format: 'JSONEachRow',
          query_params: { projectId, start: startMs, end: endMs }
        }).catch(() => null),
        clickhouse.query({
          query: requestsQuery,
          format: 'JSONEachRow',
          query_params: { projectId, start: startMs, end: endMs }
        })
      ]);

      let cpuRows: any[] = cpuRollupRes ? await cpuRollupRes.json() : [];
      if (cpuRows.length === 0) {
        const cpuRawRes = await clickhouse.query({
          query: cpuRawQuery,
          format: 'JSONEachRow',
          query_params: { projectId, start: startMs, end: endMs }
        });
        cpuRows = await cpuRawRes.json();
      }
      const requestRows: any[] = await requestsResult.json();

      // Convert ClickHouse hour bucket string into UTC ISO string
      const toUtcIso = (bucketVal: unknown) => {
        const raw = String(bucketVal || '').trim();
        if (!raw) return new Date().toISOString();
        if (raw.includes('T')) return raw.endsWith('Z') ? raw : `${raw}Z`;
        if (raw.includes(' ')) return new Date(`${raw.replace(' ', 'T')}Z`).toISOString();
        return new Date(`${raw}T00:00:00.000Z`).toISOString();
      };

      // Each hourly bucket contributes avg_utilization * 1h = Core-hrs for that hour
      const cpuFormatted = cpuRows.map(row => ({
        date: toUtcIso(row.hour),
        value: Number(row.avg_cpu_utilization) * 1
      }));

      // Requests are aggregated per hour
      const requestsFormatted = requestRows.map(row => ({
        date: toUtcIso(row.hour),
        value: Number(row.request_count)
      }));

      // Total aggregates
      const totalCpuCoreHrs = cpuFormatted.reduce((sum, r) => sum + r.value, 0);
      const totalRequests = requestsFormatted.reduce((sum, r) => sum + r.value, 0);

      return reply.send({
        success: true,
        source: 'sdk', // So the frontend can show a badge like "via SDK"
        totals: {
          cpu: totalCpuCoreHrs,
          requests: totalRequests
        },
        usage: {
          // Shaped to match parseTimeSeries() expectations in the frontend
          cpu: {
            data: cpuFormatted.map(p => ({
              date: p.date,
              values: [{ date: p.date, value: p.value }],
              unit: 'core'
            }))
          },
          requests: {
            data: requestsFormatted.map(p => ({
              date: p.date,
              values: [{ date: p.date, value: p.value }],
              unit: 'count'
            }))
          }
        }
      });
    } catch (err: any) {
      req.log.error({ err }, 'Failed to query SDK usage metrics');
      return reply.code(500).send({ error: 'Failed to query SDK metrics', details: err.message });
    }
  });
};
