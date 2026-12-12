import { FastifyPluginAsync } from 'fastify';
import { clickhouse } from '../clickhouse.js';
import { requireAuth } from '../middleware/auth.js';

type VitalMetricName = 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';

// Lightweight bounded TTL cache (zero external version ambiguity)
class SmallTTLCache<T> {
  private map = new Map<string, { value: T; expiresAt: number }>();
  constructor(private readonly max = 500, private readonly ttlMs = 15_000) {}

  get(key: string): T | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T) {
    if (this.map.size >= this.max) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) this.map.delete(oldestKey);
    }
    this.map.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }
}

const queryCache = new SmallTTLCache<any>(500, 15_000);
const inflightQueries = new Map<string, Promise<any>>();

const CH_SAFE_SETTINGS = {
  max_execution_time: 5,
  max_memory_usage: '268435456',
} as const;

function canonicalCacheKey(prefix: string, userId: string, query: Record<string, any>): string {
  const projectId = String(query.projectId || '').trim();
  const window = String(query.window || '7d').trim();
  const device = String(query.device || 'all').trim();
  const environment = String(query.environment || 'all').trim();
  const percentile = String(query.percentile || 'p75').trim();
  const deployId = String(query.deployId || '').trim();
  return `${prefix}:${userId}:${projectId}:${window}:${device}:${environment}:${percentile}:${deployId}`;
}

async function runCoalescedCached<T>(key: string, fn: () => Promise<T>, bypassCache = false): Promise<T> {
  if (!bypassCache) {
    const cached = queryCache.get(key);
    if (cached) return cached as T;
  }

  const existing = inflightQueries.get(key);
  if (existing && !bypassCache) return existing as Promise<T>;

  const p = fn()
    .then((res) => {
      queryCache.set(key, res);
      return res;
    })
    .finally(() => {
      inflightQueries.delete(key);
    });

  inflightQueries.set(key, p);
  return p;
}

function parseWindowConfig(windowParam = '7d') {
  switch (windowParam) {
    case '1h':
      return { intervalSql: '1 HOUR', bucketSql: 'toStartOfFiveMinutes', stepMs: 5 * 60_000, numBuckets: 12 };
    case '24h':
      return { intervalSql: '24 HOUR', bucketSql: 'toStartOfHour', stepMs: 60 * 60_000, numBuckets: 24 };
    case '14d':
      return { intervalSql: '336 HOUR', bucketSql: 'toStartOfDay', stepMs: 24 * 60 * 60_000, numBuckets: 14 };
    case '30d':
      return { intervalSql: '720 HOUR', bucketSql: 'toStartOfDay', stepMs: 24 * 60 * 60_000, numBuckets: 30 };
    case '7d':
    default:
      return { intervalSql: '168 HOUR', bucketSql: 'toStartOfDay', stepMs: 24 * 60 * 60_000, numBuckets: 7 };
  }
}

function parsePercentile(p = 'p75'): { label: string; quantile: number } {
  switch (String(p).toLowerCase()) {
    case 'p90':
      return { label: 'p90', quantile: 0.9 };
    case 'p95':
      return { label: 'p95', quantile: 0.95 };
    case 'p99':
      return { label: 'p99', quantile: 0.99 };
    case 'p75':
    default:
      return { label: 'p75', quantile: 0.75 };
  }
}

// Log-normal CDF approximation used by Lighthouse / Vercel RES scoring (erf approximation)
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function logNormalScore(value: number, p10: number, median: number): number {
  if (!Number.isFinite(value) || value <= 0) return 100;
  const location = Math.log(median);
  const logRatio = Math.log(p10 / median);
  // 0.90 quantile of standard normal is -1.2815515655
  const shape = Math.abs(logRatio) / (Math.SQRT2 * 0.9061938024);
  const z = (Math.log(value) - location) / (shape * Math.SQRT2);
  const score = 0.5 * (1 - erf(z));
  return Math.max(0, Math.min(100, Math.round(score * 100)));
}

const RES_CURVES: Record<VitalMetricName, { weight: number; p10: number; median: number }> = {
  LCP: { weight: 0.25, p10: 2500, median: 4000 },
  INP: { weight: 0.3, p10: 200, median: 500 },
  CLS: { weight: 0.25, p10: 0.1, median: 0.25 },
  FCP: { weight: 0.1, p10: 1800, median: 3000 },
  TTFB: { weight: 0.1, p10: 800, median: 1800 },
};

function computeRealExperienceScore(values: Partial<Record<VitalMetricName, number>>): number | null {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const [metric, cfg] of Object.entries(RES_CURVES) as [VitalMetricName, { weight: number; p10: number; median: number }][]) {
    const val = values[metric];
    if (typeof val === 'number' && Number.isFinite(val)) {
      const s = logNormalScore(val, cfg.p10, cfg.median);
      weightedSum += s * cfg.weight;
      totalWeight += cfg.weight;
    }
  }
  if (totalWeight === 0) return null;
  return Math.round(weightedSum / totalWeight);
}

function gradeVital(metric: string, value: number): 'good' | 'needs-improvement' | 'poor' {
  if (metric === 'LCP') return value <= 2500 ? 'good' : value <= 4000 ? 'needs-improvement' : 'poor';
  if (metric === 'INP') return value <= 200 ? 'good' : value <= 500 ? 'needs-improvement' : 'poor';
  if (metric === 'CLS') return value <= 0.1 ? 'good' : value <= 0.25 ? 'needs-improvement' : 'poor';
  if (metric === 'FCP') return value <= 1800 ? 'good' : value <= 3000 ? 'needs-improvement' : 'poor';
  if (metric === 'TTFB') return value <= 800 ? 'good' : value <= 1800 ? 'needs-improvement' : 'poor';
  return 'good';
}

function buildWhereClause(query: Record<string, any>) {
  const conditions: string[] = ['project_id = {projectId: String}'];
  const params: Record<string, any> = { projectId: String(query.projectId || '') };

  const env = String(query.environment || 'all').toLowerCase();
  if (env === 'production' || env === 'preview') {
    conditions.push('environment = {environment: String}');
    params.environment = env;
  }

  const device = String(query.device || 'all').toLowerCase();
  if (device === 'desktop' || device === 'mobile' || device === 'tablet') {
    conditions.push('device = {device: String}');
    params.device = device;
  }

  if (query.deployId && String(query.deployId).trim()) {
    conditions.push('deploy_id = {deployId: String}');
    params.deployId = String(query.deployId).trim();
  }

  return { whereSql: conditions.join(' AND '), params };
}

const SPANS_DEVICE_SQL = `multiIf(
  attributes['device.type'] != '', attributes['device.type'],
  positionCaseInsensitive(attributes['http.user_agent'], 'iPad') > 0 OR positionCaseInsensitive(attributes['http.user_agent'], 'Tablet') > 0, 'tablet',
  positionCaseInsensitive(attributes['http.user_agent'], 'Mobile') > 0 OR positionCaseInsensitive(attributes['http.user_agent'], 'Android') > 0 OR positionCaseInsensitive(attributes['http.user_agent'], 'iPhone') > 0, 'mobile',
  attributes['http.user_agent'] != '' AND attributes['http.user_agent'] != 'node', 'desktop',
  'unknown'
)`;

function buildSpansWhereClause(query: Record<string, any>) {
  const conditions: string[] = [
    'project_id = {projectId: String}',
    "name = 'web-vitals'",
  ];
  const params: Record<string, any> = { projectId: String(query.projectId || '') };

  const env = String(query.environment || 'all').toLowerCase();
  if (env === 'production' || env === 'preview') {
    conditions.push("coalesce(nullIf(attributes['deployment.environment'], ''), 'production') = {environment: String}");
    params.environment = env;
  }

  const device = String(query.device || 'all').toLowerCase();
  if (device === 'desktop' || device === 'mobile' || device === 'tablet') {
    conditions.push(`${SPANS_DEVICE_SQL} = {device: String}`);
    params.device = device;
  }

  if (query.deployId && String(query.deployId).trim()) {
    conditions.push('deploy_id = {deployId: String}');
    params.deployId = String(query.deployId).trim();
  }

  return { spansWhereSql: conditions.join(' AND '), spansParams: params };
}

async function hasAnyWebVitalsRows(projectId: string, intervalSql: string): Promise<boolean> {
  const res = await clickhouse.query({
    query: `SELECT count() AS cnt FROM web_vitals WHERE project_id = {projectId: String} AND timestamp >= now() - INTERVAL ${intervalSql}`,
    query_params: { projectId },
    clickhouse_settings: CH_SAFE_SETTINGS,
    format: 'JSONEachRow',
  });
  const rows = (await res.json<any>()) as any[];
  return Number(rows?.[0]?.cnt || 0) > 0;
}

async function queryFallbackSpansVitals(query: Record<string, any>, intervalSql: string, quantileVal: number) {
  const { spansWhereSql, spansParams } = buildSpansWhereClause(query);
  const projectId = String(query.projectId || '');
  const [metricsRes, metaRes, devRes] = await Promise.all([
    clickhouse.query({
      query: `
        SELECT
          attributes['web.vital.name'] AS metric,
          quantile(${quantileVal})(toFloat64OrZero(attributes['web.vital.value'])) AS p_val,
          count() AS sample_count,
          countIf(attributes['web.vital.rating'] = 'good') AS good_count,
          countIf(attributes['web.vital.rating'] = 'needs-improvement') AS warn_count,
          countIf(attributes['web.vital.rating'] = 'poor') AS poor_count
        FROM spans
        WHERE ${spansWhereSql}
          AND start_time >= now() - INTERVAL ${intervalSql}
          AND attributes['web.vital.name'] IN ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')
        GROUP BY metric
      `,
      query_params: spansParams,
      clickhouse_settings: CH_SAFE_SETTINGS,
      format: 'JSONEachRow',
    }),
    clickhouse.query({
      query: `
        SELECT
          countDistinct(if(attributes['http.route'] = '', '/', attributes['http.route'])) AS unique_routes,
          max(start_time) AS last_event_at
        FROM spans
        WHERE ${spansWhereSql}
          AND start_time >= now() - INTERVAL ${intervalSql}
      `,
      query_params: spansParams,
      clickhouse_settings: CH_SAFE_SETTINGS,
      format: 'JSONEachRow',
    }),
    clickhouse.query({
      query: `
        SELECT
          ${SPANS_DEVICE_SQL} AS device,
          count() AS cnt
        FROM spans
        WHERE project_id = {projectId: String}
          AND name = 'web-vitals'
          AND start_time >= now() - INTERVAL ${intervalSql}
        GROUP BY device
      `,
      query_params: { projectId },
      clickhouse_settings: CH_SAFE_SETTINGS,
      format: 'JSONEachRow',
    }),
  ]);
  const rows = (await metricsRes.json<any>()) as any[];
  const meta = ((await metaRes.json<any>()) as any[])?.[0] || {};
  const deviceRows = (await devRes.json<any>()) as any[];
  return { rows, uniqueRoutes: Number(meta.unique_routes || 0), lastEventAt: meta.last_event_at || null, deviceRows };
}

export const speedInsightsRouter: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth);

  // 1. Overview: Real Experience Score + CWV P75/P90/P95 cards + Device summary
  app.get('/overview', async (req, reply) => {
    const query = (req.query || {}) as Record<string, any>;
    const projectId = String(query.projectId || '').trim();
    if (!projectId) return reply.status(400).send({ error: 'Missing projectId' });

    const userId = String((req as any).user?.userId || 'anon');
    if (!/^[a-zA-Z0-9_.:-]{1,64}$/.test(projectId)) {
      return reply.status(400).send({ error: 'Invalid projectId' });
    }
    const cacheKey = canonicalCacheKey('ov', userId, query);
    const cached = queryCache.get(cacheKey);
    if (cached) return cached;

    const { intervalSql } = parseWindowConfig(query.window);
    const { label: percentileLabel, quantile } = parsePercentile(query.percentile);
    const { whereSql, params } = buildWhereClause(query);

    try {
      const [metricsRes, devicesRes, metaRes] = await Promise.all([
        clickhouse.query({
          query: `
            SELECT
              metric,
              quantile(${quantile})(value) AS p_val,
              count() AS sample_count,
              countIf(rating = 'good') AS good_count,
              countIf(rating = 'needs-improvement') AS warn_count,
              countIf(rating = 'poor') AS poor_count
            FROM web_vitals
            WHERE ${whereSql}
              AND timestamp >= now() - INTERVAL ${intervalSql}
            GROUP BY metric
          `,
          query_params: params,
          clickhouse_settings: CH_SAFE_SETTINGS,
          format: 'JSONEachRow',
        }),
        clickhouse.query({
          query: `
            SELECT device, count() AS cnt
            FROM web_vitals
            WHERE project_id = {projectId: String}
              AND timestamp >= now() - INTERVAL ${intervalSql}
            GROUP BY device
          `,
          query_params: { projectId },
          clickhouse_settings: CH_SAFE_SETTINGS,
          format: 'JSONEachRow',
        }),
        clickhouse.query({
          query: `
            SELECT
              count() AS total_samples,
              max(timestamp) AS last_event_at,
              countDistinct(route) AS unique_routes
            FROM web_vitals
            WHERE ${whereSql}
              AND timestamp >= now() - INTERVAL ${intervalSql}
          `,
          query_params: params,
          clickhouse_settings: CH_SAFE_SETTINGS,
          format: 'JSONEachRow',
        }),
      ]);

      let metricRows = (await metricsRes.json<any>()) as any[];
      let deviceRows = (await devicesRes.json<any>()) as any[];
      const metaRows = (await metaRes.json<any>()) as any[];
      let source = 'web_vitals';
      let uniqueRoutes = Number(metaRows?.[0]?.unique_routes || 0);
      let lastEventAt = metaRows?.[0]?.last_event_at || null;

      // Only fall back to spans when the web_vitals table has zero rows for this project in this window
      if (metricRows.length === 0 && deviceRows.length === 0) {
        const fallback = await queryFallbackSpansVitals(query, intervalSql, quantile).catch(() => ({
          rows: [],
          uniqueRoutes: 0,
          lastEventAt: null,
          deviceRows: [],
        }));
        source = 'spans-fallback';
        metricRows = fallback.rows;
        uniqueRoutes = fallback.uniqueRoutes;
        lastEventAt = fallback.lastEventAt;
        deviceRows = fallback.deviceRows;
      }

      const valueMap: Partial<Record<VitalMetricName, number>> = {};
      const vitals = metricRows.map((r) => {
        const val = Number(r.p_val);
        const total = Number(r.sample_count) || 1;
        valueMap[r.metric as VitalMetricName] = val;
        return {
          metric: r.metric,
          value: val,
          rating: gradeVital(r.metric, val),
          sampleCount: Number(r.sample_count),
          goodPct: Math.round((Number(r.good_count) / total) * 100),
          needsWorkPct: Math.round((Number(r.warn_count) / total) * 100),
          poorPct: Math.round((Number(r.poor_count) / total) * 100),
        };
      });

      const realExperienceScore = computeRealExperienceScore(valueMap);
      const totalSamples = Number(metaRows?.[0]?.total_samples || 0) || vitals.reduce((s, v) => s + v.sampleCount, 0);

      const deviceCounts = { desktop: 0, mobile: 0, tablet: 0, unknown: 0 };
      for (const d of deviceRows) {
        if (d.device === 'desktop' || d.device === 'mobile' || d.device === 'tablet' || d.device === 'unknown') {
          deviceCounts[d.device as keyof typeof deviceCounts] = Number(d.cnt);
        }
      }

      const payload = {
        percentile: percentileLabel,
        realExperienceScore,
        totalSamples,
        uniqueRoutes,
        lastEventAt,
        deviceCounts,
        vitals,
        source,
      };
      queryCache.set(cacheKey, payload);
      return payload;
    } catch (err: any) {
      req.log.warn({ err: err?.message }, 'Speed Insights overview ClickHouse fallback');
      return {
        percentile: percentileLabel,
        realExperienceScore: null,
        totalSamples: 0,
        uniqueRoutes: 0,
        lastEventAt: null,
        deviceCounts: { desktop: 0, mobile: 0, tablet: 0 },
        vitals: [],
        _noData: true,
      };
    }
  });

  // 2. Timeseries for selected window + metric
  app.get('/timeseries', async (req, reply) => {
    const query = (req.query || {}) as Record<string, any>;
    const projectId = String(query.projectId || '').trim();
    if (!projectId) return reply.status(400).send({ error: 'Missing projectId' });

    const userId = String((req as any).user?.userId || 'anon');
    if (!/^[a-zA-Z0-9_.:-]{1,64}$/.test(projectId)) {
      return reply.status(400).send({ error: 'Invalid projectId' });
    }
    const cacheKey = canonicalCacheKey('ts', userId, query);
    const cached = queryCache.get(cacheKey);
    if (cached) return cached;

    const { intervalSql, bucketSql, stepMs, numBuckets } = parseWindowConfig(query.window);
    const { quantile } = parsePercentile(query.percentile);
    const { whereSql, params } = buildWhereClause(query);

    try {
      const res = await clickhouse.query({
        query: `
          SELECT
            ${bucketSql}(timestamp) AS bucket,
            metric,
            quantile(${quantile})(value) AS p_val,
            count() AS sample_count
          FROM web_vitals
          WHERE ${whereSql}
            AND timestamp >= now() - INTERVAL ${intervalSql}
          GROUP BY bucket, metric
          ORDER BY bucket ASC
        `,
        query_params: params,
        clickhouse_settings: CH_SAFE_SETTINGS,
        format: 'JSONEachRow',
      });
      let rows = (await res.json<any>()) as any[];

      if (rows.length === 0 && !(await hasAnyWebVitalsRows(projectId, intervalSql))) {
        const { spansWhereSql, spansParams } = buildSpansWhereClause(query);
        const fallbackTsRes = await clickhouse.query({
          query: `
            SELECT
              ${bucketSql}(start_time) AS bucket,
              attributes['web.vital.name'] AS metric,
              quantile(${quantile})(toFloat64OrZero(attributes['web.vital.value'])) AS p_val,
              count() AS sample_count
            FROM spans
            WHERE ${spansWhereSql}
              AND start_time >= now() - INTERVAL ${intervalSql}
              AND attributes['web.vital.name'] IN ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')
            GROUP BY bucket, metric
            ORDER BY bucket ASC
          `,
          query_params: spansParams,
          clickhouse_settings: CH_SAFE_SETTINGS,
          format: 'JSONEachRow',
        });
        rows = (await fallbackTsRes.json<any>()) as any[];
      }

      const bucketsMap = new Map<number, any>();
      const now = Date.now();
      const d = new Date(now);
      if (query.window === '1h') {
        d.setUTCMinutes(d.getUTCMinutes() - (d.getUTCMinutes() % 5), 0, 0);
      } else if (query.window === '24h') {
        d.setUTCMinutes(0, 0, 0);
      } else {
        d.setUTCHours(0, 0, 0, 0);
      }
      const anchor = d.getTime();
      for (let i = numBuckets - 1; i >= 0; i--) {
        const ts = anchor - i * stepMs;
        bucketsMap.set(ts, { timestamp: ts, timestampISO: new Date(ts).toISOString(), samples: 0 });
      }

      for (const r of rows) {
        const rawBucket = String(r.bucket || '').replace(' ', 'T');
        const tsStr = rawBucket.endsWith('Z') ? rawBucket : `${rawBucket}Z`;
        const ts = new Date(tsStr).getTime();
        if (Number.isNaN(ts)) continue;
        if (!bucketsMap.has(ts)) {
          bucketsMap.set(ts, { timestamp: ts, timestampISO: new Date(ts).toISOString(), samples: 0 });
        }
        const entry = bucketsMap.get(ts);
        entry[r.metric] = Number(r.p_val);
        entry.samples += Number(r.sample_count || 0);
      }

      const series = Array.from(bucketsMap.values())
        .sort((a, b) => a.timestamp - b.timestamp)
        .map((b) => ({
          ...b,
          RES: computeRealExperienceScore({
            LCP: b.LCP,
            INP: b.INP,
            CLS: b.CLS,
            FCP: b.FCP,
            TTFB: b.TTFB,
          }),
        }));

      const payload = { timeseries: series };
      queryCache.set(cacheKey, payload);
      return payload;
    } catch (err: any) {
      req.log.warn({ err: err?.message }, 'Speed Insights timeseries ClickHouse fallback');
      return { timeseries: [], _noData: true };
    }
  });

  // 3. Per-route CWV matrix + slowest DOM attribution element
  app.get('/routes', async (req, reply) => {
    const query = (req.query || {}) as Record<string, any>;
    const projectId = String(query.projectId || '').trim();
    if (!projectId) return reply.status(400).send({ error: 'Missing projectId' });

    const userId = String((req as any).user?.userId || 'anon');
    if (!/^[a-zA-Z0-9_.:-]{1,64}$/.test(projectId)) {
      return reply.status(400).send({ error: 'Invalid projectId' });
    }
    const cacheKey = canonicalCacheKey('rt', userId, query);
    const cached = queryCache.get(cacheKey);
    if (cached) return cached;

    const { intervalSql } = parseWindowConfig(query.window);
    const { quantile } = parsePercentile(query.percentile);
    const { whereSql, params } = buildWhereClause(query);

    try {
      const res = await clickhouse.query({
        query: `
          SELECT
            route,
            metric,
            quantile(${quantile})(value) AS p_val,
            count() AS sample_count,
            anyIf(attribution, attribution != '' AND rating != 'good') AS slow_target,
            anyIf(attribution, attribution != '') AS any_target
          FROM web_vitals
          WHERE ${whereSql}
            AND timestamp >= now() - INTERVAL ${intervalSql}
          GROUP BY route, metric
          ORDER BY sample_count DESC
          LIMIT 500
        `,
        query_params: params,
        clickhouse_settings: CH_SAFE_SETTINGS,
        format: 'JSONEachRow',
      });
      let rows = (await res.json<any>()) as any[];

      if (rows.length === 0 && !(await hasAnyWebVitalsRows(projectId, intervalSql))) {
        const { spansWhereSql, spansParams } = buildSpansWhereClause(query);
        const fallbackRtRes = await clickhouse.query({
          query: `
            SELECT
              if(attributes['http.route'] = '', '/', attributes['http.route']) AS route,
              attributes['web.vital.name'] AS metric,
              quantile(${quantile})(toFloat64OrZero(attributes['web.vital.value'])) AS p_val,
              count() AS sample_count,
              '' AS slow_target,
              '' AS any_target
            FROM spans
            WHERE ${spansWhereSql}
              AND start_time >= now() - INTERVAL ${intervalSql}
              AND attributes['web.vital.name'] IN ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')
            GROUP BY route, metric
            ORDER BY sample_count DESC
            LIMIT 500
          `,
          query_params: spansParams,
          clickhouse_settings: CH_SAFE_SETTINGS,
          format: 'JSONEachRow',
        });
        rows = (await fallbackRtRes.json<any>()) as any[];
      }

      const routeMap = new Map<string, any>();
      for (const r of rows) {
        if (!routeMap.has(r.route)) {
          routeMap.set(r.route, {
            route: r.route,
            samples: 0,
            metrics: {} as Partial<Record<VitalMetricName, { value: number; rating: string; count: number }>>,
            topAttribution: '',
          });
        }
        const entry = routeMap.get(r.route);
        const val = Number(r.p_val);
        entry.metrics[r.metric] = {
          value: val,
          rating: gradeVital(r.metric, val),
          count: Number(r.sample_count),
        };
        entry.samples += Number(r.sample_count);
        if (!entry.topAttribution && (r.slow_target || r.any_target)) {
          entry.topAttribution = r.slow_target || r.any_target;
        }
      }

      const routes = Array.from(routeMap.values())
        .map((rt) => {
          const vals: Partial<Record<VitalMetricName, number>> = {
            LCP: rt.metrics.LCP?.value,
            INP: rt.metrics.INP?.value,
            CLS: rt.metrics.CLS?.value,
            FCP: rt.metrics.FCP?.value,
            TTFB: rt.metrics.TTFB?.value,
          };
          return {
            ...rt,
            score: computeRealExperienceScore(vals),
          };
        })
        .sort((a, b) => b.samples - a.samples)
        .slice(0, 50);

      const payload = { routes };
      queryCache.set(cacheKey, payload);
      return payload;
    } catch (err: any) {
      req.log.warn({ err: err?.message }, 'Speed Insights routes fallback');
      return { routes: [], _noData: true };
    }
  });

  // 4. Audience & Technology Breakdowns (Country, Browser, OS, Device, Connection)
  app.get('/breakdowns', async (req, reply) => {
    const query = (req.query || {}) as Record<string, any>;
    const projectId = String(query.projectId || '').trim();
    if (!projectId) return reply.status(400).send({ error: 'Missing projectId' });

    const userId = String((req as any).user?.userId || 'anon');
    if (!/^[a-zA-Z0-9_.:-]{1,64}$/.test(projectId)) {
      return reply.status(400).send({ error: 'Invalid projectId' });
    }
    const cacheKey = canonicalCacheKey('bk', userId, query);
    const cached = queryCache.get(cacheKey);
    if (cached) return cached;

    const { intervalSql } = parseWindowConfig(query.window);
    const { quantile } = parsePercentile(query.percentile);
    const { whereSql, params } = buildWhereClause(query);

    const queryDimension = async (col: 'country' | 'browser' | 'os' | 'device' | 'connection') => {
      const res = await clickhouse.query({
        query: `
          SELECT
            ${col} AS key,
            count() AS samples,
            quantileIf(${quantile})(value, metric = 'LCP') AS lcp,
            quantileIf(${quantile})(value, metric = 'INP') AS inp,
            quantileIf(${quantile})(value, metric = 'CLS') AS cls
          FROM web_vitals
          WHERE ${whereSql}
            AND timestamp >= now() - INTERVAL ${intervalSql}
          GROUP BY key
          ORDER BY samples DESC
          LIMIT 15
        `,
        query_params: params,
        clickhouse_settings: CH_SAFE_SETTINGS,
        format: 'JSONEachRow',
      });
      const rows = (await res.json<any>()) as any[];
      const mapBreakdownRows = (list: any[]) => {
        const total = list.reduce((s, r) => s + Number(r.samples || 0), 0) || 1;
        return list.map((r) => {
          const lcpVal = r.lcp !== null && r.lcp !== undefined && Number.isFinite(Number(r.lcp)) ? Number(r.lcp) : undefined;
          const inpVal = r.inp !== null && r.inp !== undefined && Number.isFinite(Number(r.inp)) ? Number(r.inp) : undefined;
          const clsVal = r.cls !== null && r.cls !== undefined && Number.isFinite(Number(r.cls)) ? Number(r.cls) : undefined;
          return {
            name: r.key || 'Unknown',
            samples: Number(r.samples),
            sharePct: Math.round((Number(r.samples) / total) * 100),
            lcp: lcpVal ?? null,
            inp: inpVal ?? null,
            cls: clsVal ?? null,
            score: computeRealExperienceScore({ LCP: lcpVal, INP: inpVal, CLS: clsVal }),
          };
        });
      };

      if (rows.length === 0 && !(await hasAnyWebVitalsRows(projectId, intervalSql)) && (col === 'connection' || col === 'country')) {
        const { spansWhereSql, spansParams } = buildSpansWhereClause(query);
        const attrKey = col === 'connection' ? "attributes['network.effective_type']" : "'Unknown'";
        const fbRes = await clickhouse.query({
          query: `
            SELECT
              if(${attrKey} = '', 'unknown', ${attrKey}) AS key,
              count() AS samples,
              quantileIf(${quantile})(toFloat64OrZero(attributes['web.vital.value']), attributes['web.vital.name'] = 'LCP') AS lcp,
              quantileIf(${quantile})(toFloat64OrZero(attributes['web.vital.value']), attributes['web.vital.name'] = 'INP') AS inp,
              quantileIf(${quantile})(toFloat64OrZero(attributes['web.vital.value']), attributes['web.vital.name'] = 'CLS') AS cls
            FROM spans
            WHERE ${spansWhereSql}
              AND start_time >= now() - INTERVAL ${intervalSql}
            GROUP BY key
            ORDER BY samples DESC
            LIMIT 15
          `,
          query_params: spansParams,
          clickhouse_settings: CH_SAFE_SETTINGS,
          format: 'JSONEachRow',
        });
        const fbRows = (await fbRes.json<any>()) as any[];
        return mapBreakdownRows(fbRows);
      }
      return mapBreakdownRows(rows);
    };

    try {
      const [countries, browsers, operatingSystems, connections] = await Promise.all([
        queryDimension('country'),
        queryDimension('browser'),
        queryDimension('os'),
        queryDimension('connection'),
      ]);

      const payload = { countries, browsers, operatingSystems, connections };
      queryCache.set(cacheKey, payload);
      return payload;
    } catch (err: any) {
      req.log.warn({ err: err?.message }, 'Speed Insights breakdowns fallback');
      return { countries: [], browsers: [], operatingSystems: [], connections: [], _noData: true };
    }
  });

  // 5. Unified Single-Pass Multi-Percentile Bundle (p75 + p90 + p95 in 1 HTTP call)
  app.get('/bundle', async (req, reply) => {
    const query = (req.query || {}) as Record<string, any>;
    const projectId = String(query.projectId || '').trim();
    if (!projectId) return reply.status(400).send({ error: 'Missing projectId' });

    const userId = String((req as any).user?.userId || 'anon');
    if (!/^[a-zA-Z0-9_.:-]{1,64}$/.test(projectId)) {
      return reply.status(400).send({ error: 'Invalid projectId' });
    }

    const bypassCache = String(query.refresh || '') === '1';
    const cacheKey = canonicalCacheKey('bdl', userId, { ...query, percentile: 'multi' });

    return runCoalescedCached(
      cacheKey,
      async () => {
        const { intervalSql, bucketSql, stepMs, numBuckets } = parseWindowConfig(query.window);
        const { whereSql, params } = buildWhereClause(query);
        const { spansWhereSql, spansParams } = buildSpansWhereClause(query);

        const buildDimQuery = (col: 'country' | 'browser' | 'os' | 'connection') =>
          clickhouse.query({
            query: `
              SELECT
                ${col} AS key,
                count() AS samples,
                quantilesIf(0.75, 0.90, 0.95)(value, metric = 'LCP') AS lcp_q,
                quantilesIf(0.75, 0.90, 0.95)(value, metric = 'INP') AS inp_q,
                quantilesIf(0.75, 0.90, 0.95)(value, metric = 'CLS') AS cls_q
              FROM web_vitals
              WHERE ${whereSql}
                AND timestamp >= now() - INTERVAL ${intervalSql}
              GROUP BY key
              ORDER BY samples DESC
              LIMIT 15
            `,
            query_params: params,
            clickhouse_settings: CH_SAFE_SETTINGS,
            format: 'JSONEachRow',
          });

        try {
          const [
            metricsRes,
            devicesRes,
            metaRes,
            tsRes,
            rtRes,
            countryRes,
            browserRes,
            osRes,
            connRes,
          ] = await Promise.all([
            clickhouse.query({
              query: `
                SELECT
                  metric,
                  quantiles(0.75, 0.90, 0.95)(value) AS q_vals,
                  count() AS sample_count,
                  countIf(rating = 'good') AS good_count,
                  countIf(rating = 'needs-improvement') AS warn_count,
                  countIf(rating = 'poor') AS poor_count
                FROM web_vitals
                WHERE ${whereSql}
                  AND timestamp >= now() - INTERVAL ${intervalSql}
                GROUP BY metric
              `,
              query_params: params,
              clickhouse_settings: CH_SAFE_SETTINGS,
              format: 'JSONEachRow',
            }),
            clickhouse.query({
              query: `
                SELECT device, count() AS cnt
                FROM web_vitals
                WHERE project_id = {projectId: String}
                  AND timestamp >= now() - INTERVAL ${intervalSql}
                GROUP BY device
              `,
              query_params: { projectId },
              clickhouse_settings: CH_SAFE_SETTINGS,
              format: 'JSONEachRow',
            }),
            clickhouse.query({
              query: `
                SELECT
                  count() AS total_samples,
                  max(timestamp) AS last_event_at,
                  countDistinct(route) AS unique_routes
                FROM web_vitals
                WHERE ${whereSql}
                  AND timestamp >= now() - INTERVAL ${intervalSql}
              `,
              query_params: params,
              clickhouse_settings: CH_SAFE_SETTINGS,
              format: 'JSONEachRow',
            }),
            clickhouse.query({
              query: `
                SELECT
                  ${bucketSql}(timestamp) AS bucket,
                  metric,
                  quantiles(0.75, 0.90, 0.95)(value) AS q_vals,
                  count() AS sample_count
                FROM web_vitals
                WHERE ${whereSql}
                  AND timestamp >= now() - INTERVAL ${intervalSql}
                GROUP BY bucket, metric
                ORDER BY bucket ASC
              `,
              query_params: params,
              clickhouse_settings: CH_SAFE_SETTINGS,
              format: 'JSONEachRow',
            }),
            clickhouse.query({
              query: `
                SELECT
                  route,
                  metric,
                  quantiles(0.75, 0.90, 0.95)(value) AS q_vals,
                  count() AS sample_count,
                  anyIf(attribution, attribution != '' AND rating != 'good') AS slow_target,
                  anyIf(attribution, attribution != '') AS any_target
                FROM web_vitals
                WHERE ${whereSql}
                  AND timestamp >= now() - INTERVAL ${intervalSql}
                GROUP BY route, metric
                ORDER BY sample_count DESC
                LIMIT 500
              `,
              query_params: params,
              clickhouse_settings: CH_SAFE_SETTINGS,
              format: 'JSONEachRow',
            }),
            buildDimQuery('country'),
            buildDimQuery('browser'),
            buildDimQuery('os'),
            buildDimQuery('connection'),
          ]);

          let metricRows = (await metricsRes.json<any>()) as any[];
          let deviceRows = (await devicesRes.json<any>()) as any[];
          const metaRows = (await metaRes.json<any>()) as any[];
          let tsRows = (await tsRes.json<any>()) as any[];
          let rtRows = (await rtRes.json<any>()) as any[];
          const countryRows = (await countryRes.json<any>()) as any[];
          const browserRows = (await browserRes.json<any>()) as any[];
          const osRows = (await osRes.json<any>()) as any[];
          let connRows = (await connRes.json<any>()) as any[];

          let source = 'web_vitals';
          let uniqueRoutes = Number(metaRows?.[0]?.unique_routes || 0);
          let lastEventAt = metaRows?.[0]?.last_event_at || null;
          let totalSamples = Number(metaRows?.[0]?.total_samples || 0);

          if (metricRows.length === 0 && deviceRows.length === 0) {
            source = 'spans-fallback';
            const [fbMet, fbMeta, fbDev, fbTs, fbRt] = await Promise.all([
              clickhouse.query({
                query: `
                  SELECT
                    attributes['web.vital.name'] AS metric,
                    quantiles(0.75, 0.90, 0.95)(toFloat64OrZero(attributes['web.vital.value'])) AS q_vals,
                    count() AS sample_count,
                    countIf(attributes['web.vital.rating'] = 'good') AS good_count,
                    countIf(attributes['web.vital.rating'] = 'needs-improvement') AS warn_count,
                    countIf(attributes['web.vital.rating'] = 'poor') AS poor_count
                  FROM spans
                  WHERE ${spansWhereSql}
                    AND start_time >= now() - INTERVAL ${intervalSql}
                    AND attributes['web.vital.name'] IN ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')
                  GROUP BY metric
                `,
                query_params: spansParams,
                clickhouse_settings: CH_SAFE_SETTINGS,
                format: 'JSONEachRow',
              }),
              clickhouse.query({
                query: `
                  SELECT
                    countDistinct(if(attributes['http.route'] = '', '/', attributes['http.route'])) AS unique_routes,
                    max(start_time) AS last_event_at
                  FROM spans
                  WHERE ${spansWhereSql}
                    AND start_time >= now() - INTERVAL ${intervalSql}
                `,
                query_params: spansParams,
                clickhouse_settings: CH_SAFE_SETTINGS,
                format: 'JSONEachRow',
              }),
              clickhouse.query({
                query: `
                  SELECT ${SPANS_DEVICE_SQL} AS device, count() AS cnt
                  FROM spans
                  WHERE project_id = {projectId: String}
                    AND name = 'web-vitals'
                    AND start_time >= now() - INTERVAL ${intervalSql}
                  GROUP BY device
                `,
                query_params: { projectId },
                clickhouse_settings: CH_SAFE_SETTINGS,
                format: 'JSONEachRow',
              }),
              clickhouse.query({
                query: `
                  SELECT
                    ${bucketSql}(start_time) AS bucket,
                    attributes['web.vital.name'] AS metric,
                    quantiles(0.75, 0.90, 0.95)(toFloat64OrZero(attributes['web.vital.value'])) AS q_vals,
                    count() AS sample_count
                  FROM spans
                  WHERE ${spansWhereSql}
                    AND start_time >= now() - INTERVAL ${intervalSql}
                    AND attributes['web.vital.name'] IN ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')
                  GROUP BY bucket, metric
                  ORDER BY bucket ASC
                `,
                query_params: spansParams,
                clickhouse_settings: CH_SAFE_SETTINGS,
                format: 'JSONEachRow',
              }),
              clickhouse.query({
                query: `
                  SELECT
                    if(attributes['http.route'] = '', '/', attributes['http.route']) AS route,
                    attributes['web.vital.name'] AS metric,
                    quantiles(0.75, 0.90, 0.95)(toFloat64OrZero(attributes['web.vital.value'])) AS q_vals,
                    count() AS sample_count,
                    '' AS slow_target,
                    '' AS any_target
                  FROM spans
                  WHERE ${spansWhereSql}
                    AND start_time >= now() - INTERVAL ${intervalSql}
                    AND attributes['web.vital.name'] IN ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')
                  GROUP BY route, metric
                  ORDER BY sample_count DESC
                  LIMIT 500
                `,
                query_params: spansParams,
                clickhouse_settings: CH_SAFE_SETTINGS,
                format: 'JSONEachRow',
              }),
            ]);

            metricRows = (await fbMet.json<any>()) as any[];
            const fbMetaRow = ((await fbMeta.json<any>()) as any[])?.[0] || {};
            deviceRows = (await fbDev.json<any>()) as any[];
            tsRows = (await fbTs.json<any>()) as any[];
            rtRows = (await fbRt.json<any>()) as any[];
            uniqueRoutes = Number(fbMetaRow.unique_routes || 0);
            lastEventAt = fbMetaRow.last_event_at || null;
          }

          const deviceCounts = { desktop: 0, mobile: 0, tablet: 0, unknown: 0 };
          for (const d of deviceRows) {
            if (d.device === 'desktop' || d.device === 'mobile' || d.device === 'tablet' || d.device === 'unknown') {
              deviceCounts[d.device as keyof typeof deviceCounts] = Number(d.cnt);
            }
          }

          const percentiles: { key: 'p75' | 'p90' | 'p95'; idx: 0 | 1 | 2 }[] = [
            { key: 'p75', idx: 0 },
            { key: 'p90', idx: 1 },
            { key: 'p95', idx: 2 },
          ];

          const mapBreakdownsForIdx = (list: any[], qIdx: 0 | 1 | 2) => {
            const total = list.reduce((s, r) => s + Number(r.samples || 0), 0) || 1;
            return list.map((r) => {
              const rawLcp = Array.isArray(r.lcp_q) ? r.lcp_q[qIdx] : undefined;
              const rawInp = Array.isArray(r.inp_q) ? r.inp_q[qIdx] : undefined;
              const rawCls = Array.isArray(r.cls_q) ? r.cls_q[qIdx] : undefined;
              const lcpVal = rawLcp !== null && rawLcp !== undefined && Number.isFinite(Number(rawLcp)) ? Number(rawLcp) : undefined;
              const inpVal = rawInp !== null && rawInp !== undefined && Number.isFinite(Number(rawInp)) ? Number(rawInp) : undefined;
              const clsVal = rawCls !== null && rawCls !== undefined && Number.isFinite(Number(rawCls)) ? Number(rawCls) : undefined;
              return {
                name: r.key || 'Unknown',
                samples: Number(r.samples),
                sharePct: Math.round((Number(r.samples) / total) * 100),
                lcp: lcpVal ?? null,
                inp: inpVal ?? null,
                cls: clsVal ?? null,
                score: computeRealExperienceScore({ LCP: lcpVal, INP: inpVal, CLS: clsVal }),
              };
            });
          };

          const byPercentile: Record<'p75' | 'p90' | 'p95', any> = { p75: {}, p90: {}, p95: {} };

          for (const { key, idx } of percentiles) {
            const valueMap: Partial<Record<VitalMetricName, number>> = {};
            const vitals = metricRows.map((r) => {
              const val = Number(Array.isArray(r.q_vals) ? r.q_vals[idx] : r.p_val);
              const total = Number(r.sample_count) || 1;
              valueMap[r.metric as VitalMetricName] = val;
              return {
                metric: r.metric,
                value: val,
                rating: gradeVital(r.metric, val),
                sampleCount: Number(r.sample_count),
                goodPct: Math.round((Number(r.good_count) / total) * 100),
                needsWorkPct: Math.round((Number(r.warn_count) / total) * 100),
                poorPct: Math.round((Number(r.poor_count) / total) * 100),
              };
            });

            const sampleSum = totalSamples || vitals.reduce((s, v) => s + v.sampleCount, 0);
            const overview = {
              percentile: key,
              realExperienceScore: computeRealExperienceScore(valueMap),
              totalSamples: sampleSum,
              uniqueRoutes,
              lastEventAt,
              deviceCounts,
              vitals,
              source,
            };

            // Timeseries buckets
            const bucketsMap = new Map<number, any>();
            const now = Date.now();
            const d = new Date(now);
            if (query.window === '1h') {
              d.setUTCMinutes(d.getUTCMinutes() - (d.getUTCMinutes() % 5), 0, 0);
            } else if (query.window === '24h') {
              d.setUTCMinutes(0, 0, 0);
            } else {
              d.setUTCHours(0, 0, 0, 0);
            }
            const anchor = d.getTime();
            for (let i = numBuckets - 1; i >= 0; i--) {
              const ts = anchor - i * stepMs;
              bucketsMap.set(ts, { timestamp: ts, timestampISO: new Date(ts).toISOString(), samples: 0 });
            }
            for (const r of tsRows) {
              const rawBucket = String(r.bucket || '').replace(' ', 'T');
              const tsStr = rawBucket.endsWith('Z') ? rawBucket : `${rawBucket}Z`;
              const ts = new Date(tsStr).getTime();
              if (Number.isNaN(ts)) continue;
              if (!bucketsMap.has(ts)) {
                bucketsMap.set(ts, { timestamp: ts, timestampISO: new Date(ts).toISOString(), samples: 0 });
              }
              const entry = bucketsMap.get(ts);
              entry[r.metric] = Number(Array.isArray(r.q_vals) ? r.q_vals[idx] : r.p_val);
              entry.samples += Number(r.sample_count || 0);
            }
            const timeseries = Array.from(bucketsMap.values())
              .sort((a, b) => a.timestamp - b.timestamp)
              .map((b) => ({
                ...b,
                RES: computeRealExperienceScore({
                  LCP: b.LCP,
                  INP: b.INP,
                  CLS: b.CLS,
                  FCP: b.FCP,
                  TTFB: b.TTFB,
                }),
              }));

            // Routes matrix
            const routeMap = new Map<string, any>();
            for (const r of rtRows) {
              if (!routeMap.has(r.route)) {
                routeMap.set(r.route, {
                  route: r.route,
                  samples: 0,
                  metrics: {} as Partial<Record<VitalMetricName, { value: number; rating: string; count: number }>>,
                  topAttribution: '',
                });
              }
              const entry = routeMap.get(r.route);
              const val = Number(Array.isArray(r.q_vals) ? r.q_vals[idx] : r.p_val);
              entry.metrics[r.metric] = {
                value: val,
                rating: gradeVital(r.metric, val),
                count: Number(r.sample_count),
              };
              entry.samples += Number(r.sample_count);
              if (!entry.topAttribution && (r.slow_target || r.any_target)) {
                entry.topAttribution = r.slow_target || r.any_target;
              }
            }
            const routes = Array.from(routeMap.values())
              .map((rt) => ({
                ...rt,
                score: computeRealExperienceScore({
                  LCP: rt.metrics.LCP?.value,
                  INP: rt.metrics.INP?.value,
                  CLS: rt.metrics.CLS?.value,
                  FCP: rt.metrics.FCP?.value,
                  TTFB: rt.metrics.TTFB?.value,
                }),
              }))
              .sort((a, b) => b.samples - a.samples)
              .slice(0, 50);

            byPercentile[key] = {
              overview,
              timeseries,
              routes,
              breakdowns: {
                countries: mapBreakdownsForIdx(countryRows, idx),
                browsers: mapBreakdownsForIdx(browserRows, idx),
                operatingSystems: mapBreakdownsForIdx(osRows, idx),
                connections: mapBreakdownsForIdx(connRows, idx),
              },
            };
          }

          return {
            deviceCounts,
            source,
            lastEventAt,
            byPercentile,
          };
        } catch (err: any) {
          req.log.warn({ err: err?.message }, 'Speed Insights bundle ClickHouse fallback');
          const emptyOv = {
            percentile: 'p75',
            realExperienceScore: null,
            totalSamples: 0,
            uniqueRoutes: 0,
            lastEventAt: null,
            deviceCounts: { desktop: 0, mobile: 0, tablet: 0, unknown: 0 },
            vitals: [],
            _noData: true,
          };
          const emptySlice = {
            overview: emptyOv,
            timeseries: [],
            routes: [],
            breakdowns: { countries: [], browsers: [], operatingSystems: [], connections: [] },
          };
          return {
            deviceCounts: emptyOv.deviceCounts,
            source: 'web_vitals',
            lastEventAt: null,
            byPercentile: { p75: emptySlice, p90: emptySlice, p95: emptySlice },
          };
        }
      },
      bypassCache
    );
  });
};
