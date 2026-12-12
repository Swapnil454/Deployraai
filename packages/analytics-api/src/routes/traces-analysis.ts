import { FastifyPluginAsync } from 'fastify';
import { clickhouse } from '../clickhouse.js';
import { requireAuth } from '../middleware/auth.js';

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

export const tracesAnalysisRouter: FastifyPluginAsync = async (app) => {
  app.get('/dashboard', { preHandler: requireAuth }, async (req, reply) => {
    const { projectId, window = '24h' } = req.query as any;

    if (!projectId) {
      return reply.status(400).send({ error: 'Missing projectId' });
    }

    // Determine interval based on window
    let trunc = 'hour';
    let chInterval = '24 HOUR';
    if (window === '1h') {
      trunc = 'minute';
      chInterval = '1 HOUR';
    } else if (window === '7d') {
      trunc = 'day';
      chInterval = '168 HOUR';
    }

    const safeCH = async <T>(q: string): Promise<T[]> => {
      try {
        const res = await clickhouse.query({
          query: q,
          query_params: { trunc, projectId },
          format: 'JSONEachRow',
        });
        return (await res.json()) as T[];
      } catch (err: any) {
        req.log.warn({ msg: err?.message }, 'Analysis ClickHouse query skipped/failed');
        return [];
      }
    };

    // Deduplicated HTTP entry spans per service (includes cross-service frontend->backend traces,
    // excludes intra-service duplicate child spans, self-telemetry retries, and internal DB/TCP handshakes).
    const entrySpansSubquery = `
      SELECT
        c.span_id AS span_id,
        c.start_time AS start_time,
        c.duration_ms AS duration_ms,
        c.status_code AS status_code,
        c.svc AS svc,
        c.runtime AS runtime,
        c.http_method AS http_method,
        c.http_status AS http_status,
        c.endpoint AS endpoint
      FROM (
        SELECT
          span_id,
          parent_span_id,
          start_time,
          duration_ms,
          status_code,
          coalesce(nullIf(attributes['service.name'], ''), 'service') AS svc,
          multiIf(
            attributes['telemetry.sdk.language'] = 'webjs' OR attributes['telemetry.sdk.language'] = 'browser' OR attributes['service.name'] LIKE '%Frontend%', 'browser',
            lower(attributes['runtime']) LIKE '%edge%' OR lower(attributes['service.name']) LIKE '%edge%', 'edge',
            attributes['runtime'] != '', attributes['runtime'],
            attributes['telemetry.sdk.language'] != '', attributes['telemetry.sdk.language'],
            'nodejs'
          ) AS runtime,
          coalesce(nullIf(attributes['db.system'], ''), attributes['db.system.name']) AS db_system,
          coalesce(nullIf(attributes['http.method'], ''), attributes['http.request.method']) AS http_method,
          coalesce(nullIf(attributes['http.status_code'], ''), attributes['http.response.status_code']) AS http_status,
          replaceRegexpOne(
            coalesce(
              nullIf(attributes['http.route'], ''),
              nullIf(attributes['http.target'], ''),
              nullIf(attributes['url.path'], ''),
              replaceRegexpOne(coalesce(nullIf(attributes['http.url'], ''), attributes['url.full'], name), '^https?://[^/]+', '')
            ),
            '\\?.*$',
            ''
          ) AS endpoint,
          name
        FROM spans
        WHERE project_id = {projectId: String}
          AND start_time >= now() - INTERVAL ${chInterval}
          AND ${SELF_TELEMETRY_FILTER}
      ) AS c
      LEFT JOIN (
        SELECT span_id, coalesce(nullIf(attributes['service.name'], ''), 'service') AS svc
        FROM spans
        WHERE project_id = {projectId: String}
          AND start_time >= now() - INTERVAL ${chInterval}
          AND attributes['db.system'] = ''
          AND attributes['db.system.name'] = ''
      ) AS p ON c.parent_span_id = p.span_id AND c.svc = p.svc
      WHERE p.span_id = ''
        AND c.db_system = ''
        AND c.http_method != ''
        AND c.name NOT IN ('dns.lookup', 'tcp.connect', 'tls.connect')
    `;

    try {
      // 1. Summary KPIs
      const summaryQ = `
        SELECT
          count() AS total_requests,
          countIf(http_method NOT IN ('HEAD', 'OPTIONS')) AS app_requests,
          countIf(http_method IN ('HEAD', 'OPTIONS')) AS probe_requests,
          countIf(
            (http_status != '' AND toInt32OrZero(http_status) > 0 AND toInt32OrZero(http_status) < 400)
            OR (toInt32OrZero(http_status) = 0 AND status_code != 2)
          ) AS success_count,
          countIf(toInt32OrZero(http_status) >= 400 AND toInt32OrZero(http_status) < 500) AS client_error_count,
          countIf(status_code = 2 OR toInt32OrZero(http_status) >= 500) AS server_error_count,
          avg(duration_ms) AS avg_latency,
          quantile(0.5)(duration_ms) AS p50_latency,
          quantile(0.9)(duration_ms) AS p90_latency,
          quantile(0.95)(duration_ms) AS p95_latency,
          quantile(0.99)(duration_ms) AS p99_latency
        FROM (${entrySpansSubquery})
      `;

      // 2. Traffic Timeseries per Runtime (Edge, Node, Browser, Python, Go, etc.)
      const trafficQ = `
        SELECT
          dateTrunc({trunc: String}, start_time) AS bucket,
          runtime,
          count() AS volume,
          avg(duration_ms) AS avg_latency,
          sum(if(status_code = 2 OR toInt32OrZero(http_status) >= 400, 1, 0)) AS errors
        FROM (${entrySpansSubquery})
        GROUP BY bucket, runtime
        ORDER BY bucket ASC
      `;

      // 3. HTTP Status Code Distribution (accurate codes, no fake 0 or DB spans)
      const statusQ = `
        SELECT
          if(http_status != '' AND toInt32OrZero(http_status) > 0, http_status, if(status_code = 2, '500', '200')) AS code,
          count() AS count
        FROM (${entrySpansSubquery})
        GROUP BY code
        ORDER BY count DESC
      `;

      // 4. Real Latency Percentiles by Runtime + App API tier
      const latencyQ = `
        SELECT runtime, requests, p50, p90, p95, p99, avg_latency FROM (
          SELECT
            runtime,
            count() AS requests,
            quantile(0.5)(duration_ms) AS p50,
            quantile(0.9)(duration_ms) AS p90,
            quantile(0.95)(duration_ms) AS p95,
            quantile(0.99)(duration_ms) AS p99,
            avg(duration_ms) AS avg_latency
          FROM (${entrySpansSubquery})
          GROUP BY runtime
          UNION ALL
          SELECT
            'backend_app' AS runtime,
            count() AS requests,
            quantile(0.5)(duration_ms) AS p50,
            quantile(0.9)(duration_ms) AS p90,
            quantile(0.95)(duration_ms) AS p95,
            quantile(0.99)(duration_ms) AS p99,
            avg(duration_ms) AS avg_latency
          FROM (${entrySpansSubquery})
          WHERE runtime != 'browser' AND http_method NOT IN ('HEAD', 'OPTIONS')
          HAVING requests > 0
          UNION ALL
          SELECT
            concat('db:', coalesce(nullIf(attributes['db.system'], ''), attributes['db.system.name'])) AS runtime,
            count() AS requests,
            quantile(0.5)(duration_ms) AS p50,
            quantile(0.9)(duration_ms) AS p90,
            quantile(0.95)(duration_ms) AS p95,
            quantile(0.99)(duration_ms) AS p99,
            avg(duration_ms) AS avg_latency
          FROM spans
          WHERE project_id = {projectId: String}
            AND start_time >= now() - INTERVAL ${chInterval}
            AND (attributes['db.system'] != '' OR attributes['db.system.name'] != '')
          GROUP BY runtime
          HAVING requests > 0
        )
        ORDER BY p90 DESC
      `;

      // 5. Top Slowest Endpoints (exact quantiles, never morphed)
      const slowestQ = `
        SELECT
          svc,
          endpoint,
          http_method AS method,
          count() AS hits,
          avg(duration_ms) AS avg_latency,
          quantile(0.5)(duration_ms) AS p50_latency,
          quantile(0.9)(duration_ms) AS p90_latency,
          quantile(0.95)(duration_ms) AS p95_latency,
          sum(if(status_code = 2 OR toInt32OrZero(http_status) >= 400, 1, 0)) AS errors
        FROM (${entrySpansSubquery})
        WHERE http_method NOT IN ('HEAD', 'OPTIONS')
        GROUP BY svc, endpoint, method
        ORDER BY p90_latency DESC
        LIMIT 12
      `;

      // 6. Top Errored Endpoints (catches real 4xx & 5xx errors with HTTP codes)
      const errorsQ = `
        SELECT
          svc,
          endpoint,
          http_method AS method,
          count() AS hits,
          sum(if(status_code = 2 OR toInt32OrZero(http_status) >= 400, 1, 0)) AS error_count,
          sum(if(status_code = 2 OR toInt32OrZero(http_status) >= 500, 1, 0)) AS server_errors,
          sum(if(toInt32OrZero(http_status) >= 400 AND toInt32OrZero(http_status) < 500, 1, 0)) AS client_errors,
          groupUniqArray(4)(if(toInt32OrZero(http_status) >= 400, http_status, if(status_code = 2, '500', ''))) AS error_codes
        FROM (${entrySpansSubquery})
        GROUP BY svc, endpoint, method
        HAVING error_count > 0
        ORDER BY error_count DESC
        LIMIT 12
      `;

      // 7. Database Operations Breakdown
      const dbOpsQ = `
        SELECT
          coalesce(nullIf(attributes['db.system'], ''), attributes['db.system.name']) AS db_system,
          name AS operation,
          count() AS hits,
          avg(duration_ms) AS avg_latency,
          quantile(0.5)(duration_ms) AS p50_latency,
          quantile(0.95)(duration_ms) AS p95_latency,
          sum(if(status_code = 2, 1, 0)) AS errors
        FROM spans
        WHERE project_id = {projectId: String}
          AND start_time >= now() - INTERVAL ${chInterval}
          AND (attributes['db.system'] != '' OR attributes['db.system.name'] != '')
        GROUP BY db_system, operation
        ORDER BY hits DESC
        LIMIT 10
      `;

      const [summaryRows, trafficRes, statusRes, latencyRes, slowestRes, errorsRes, dbOpsRes] =
        await Promise.all([
          safeCH<any>(summaryQ),
          safeCH<any>(trafficQ),
          safeCH<any>(statusQ),
          safeCH<any>(latencyQ),
          safeCH<any>(slowestQ),
          safeCH<any>(errorsQ),
          safeCH<any>(dbOpsQ),
        ]);

      const rawSummary = summaryRows[0] || {};
      const dbTotalOps = dbOpsRes.reduce((s, r) => s + Number(r.hits || 0), 0);
      const dbWeightedLat = dbOpsRes.reduce(
        (s, r) => s + Number(r.hits || 0) * Number(r.avg_latency || 0),
        0
      );

      const summary = {
        totalRequests: Number(rawSummary.total_requests || 0),
        appRequests: Number(rawSummary.app_requests || 0),
        probeRequests: Number(rawSummary.probe_requests || 0),
        successCount: Number(rawSummary.success_count || 0),
        clientErrorCount: Number(rawSummary.client_error_count || 0),
        serverErrorCount: Number(rawSummary.server_error_count || 0),
        avgLatency: Number(rawSummary.avg_latency || 0),
        p50Latency: Number(rawSummary.p50_latency || 0),
        p90Latency: Number(rawSummary.p90_latency || 0),
        p95Latency: Number(rawSummary.p95_latency || 0),
        p99Latency: Number(rawSummary.p99_latency || 0),
        dbOps: dbTotalOps,
        dbAvgLatency: dbTotalOps > 0 ? dbWeightedLat / dbTotalOps : 0,
      };

      return {
        window,
        summary,
        traffic: trafficRes.map((r) => ({
          bucket: r.bucket,
          runtime: r.runtime,
          volume: Number(r.volume || 0),
          avg_latency: Number(r.avg_latency || 0),
          errors: Number(r.errors || 0),
        })),
        status: statusRes.map((r) => ({
          code: String(r.code || '200'),
          count: Number(r.count || 0),
        })),
        latency: latencyRes.map((r) => ({
          runtime: String(r.runtime || 'nodejs'),
          requests: Number(r.requests || 0),
          p50: Number(r.p50 || 0),
          p90: Number(r.p90 || 0),
          p95: Number(r.p95 || 0),
          p99: Number(r.p99 || 0),
          avg_latency: Number(r.avg_latency || 0),
        })),
        slowest: slowestRes.map((r) => ({
          svc: String(r.svc || 'service'),
          endpoint: String(r.endpoint || '/'),
          method: String(r.method || 'GET'),
          hits: Number(r.hits || 0),
          avg_latency: Number(r.avg_latency || 0),
          p50_latency: Number(r.p50_latency || 0),
          p90_latency: Number(r.p90_latency || 0),
          p95_latency: Number(r.p95_latency || 0),
          errors: Number(r.errors || 0),
        })),
        errors: errorsRes.map((r) => ({
          svc: String(r.svc || 'service'),
          endpoint: String(r.endpoint || '/'),
          method: String(r.method || 'GET'),
          hits: Number(r.hits || 0),
          error_count: Number(r.error_count || 0),
          server_errors: Number(r.server_errors || 0),
          client_errors: Number(r.client_errors || 0),
          error_codes: (Array.isArray(r.error_codes) ? r.error_codes : []).filter(Boolean),
        })),
        database: dbOpsRes.map((r) => ({
          db_system: String(r.db_system || 'database'),
          operation: String(r.operation || 'query'),
          hits: Number(r.hits || 0),
          avg_latency: Number(r.avg_latency || 0),
          p50_latency: Number(r.p50_latency || 0),
          p95_latency: Number(r.p95_latency || 0),
          errors: Number(r.errors || 0),
        })),
      };
    } catch (err) {
      req.log.error({ err }, 'Failed to fetch analysis dashboard data');
      return reply.status(500).send({ error: 'Failed to fetch analysis data' });
    }
  });
};
