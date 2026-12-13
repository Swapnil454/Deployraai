import { FastifyPluginAsync } from 'fastify';
import { clickhouse } from '../clickhouse.js';
import { requireAuth } from '../middleware/auth.js';

class FirewallTTLCache<T> {
  private map = new Map<string, { value: T; expiresAt: number }>();
  constructor(private readonly max = 300, private readonly ttlMs = 15_000) {}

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
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }
}

const fwCache = new FirewallTTLCache<any>(300, 15_000);
const inflightFw = new Map<string, Promise<any>>();

const CH_SAFE_SETTINGS = {
  max_execution_time: 5,
  max_memory_usage: '268435456',
} as const;

function parseWindow(windowParam = '24h') {
  switch (windowParam) {
    case '1h':
      return { intervalSql: '1 HOUR', bucketSql: 'toStartOfFiveMinutes', stepMs: 5 * 60_000, numBuckets: 12 };
    case '7d':
      return { intervalSql: '168 HOUR', bucketSql: 'toStartOfDay', stepMs: 24 * 60 * 60_000, numBuckets: 7 };
    case '30d':
      return { intervalSql: '720 HOUR', bucketSql: 'toStartOfDay', stepMs: 24 * 60 * 60_000, numBuckets: 30 };
    case '24h':
    default:
      return { intervalSql: '24 HOUR', bucketSql: 'toStartOfHour', stepMs: 60 * 60_000, numBuckets: 24 };
  }
}

const VALID_ACTIONS = new Set(['allow', 'deny', 'challenge', 'log', 'rate_limit']);

export const firewallAnalyticsRouter: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth);

  app.get('/bundle', async (req, reply) => {
    const query = (req.query || {}) as Record<string, any>;
    const projectId = String(query.projectId || '').trim();
    if (!projectId || !/^[a-zA-Z0-9_.:-]{1,64}$/.test(projectId)) {
      return reply.status(400).send({ error: 'Invalid or missing projectId' });
    }

    const windowParam = String(query.window || '24h').trim();
    const actionFilter = String(query.action || 'all').toLowerCase().trim();
    const bypass = String(query.refresh || '') === '1';
    const userId = String((req as any).user?.userId || 'anon');
    const cacheKey = `fw:${userId}:${projectId}:${windowParam}:${actionFilter}`;

    if (!bypass) {
      const hit = fwCache.get(cacheKey);
      if (hit) return hit;
    }

    const existing = !bypass ? inflightFw.get(cacheKey) : undefined;
    if (existing) return existing;

    const promise = (async () => {
      const { intervalSql, bucketSql, stepMs, numBuckets } = parseWindow(windowParam);

      const conditions = ['project_id = {projectId: String}'];
      const params: Record<string, any> = { projectId };
      if (VALID_ACTIONS.has(actionFilter)) {
        conditions.push('action = {actionFilter: String}');
        params.actionFilter = actionFilter;
      }
      const whereSql = conditions.join(' AND ');

      try {
        const [totalsRes, tsRes, botRes, pathRes, countryRes, ruleRes, recentRes, ipDigestRes, uaRes] = await Promise.all([
          clickhouse.query({
            query: `
              SELECT action, count() AS cnt
              FROM firewall_events
              WHERE project_id = {projectId: String}
                AND timestamp >= now() - INTERVAL ${intervalSql}
              GROUP BY action
            `,
            query_params: { projectId },
            clickhouse_settings: CH_SAFE_SETTINGS,
            format: 'JSONEachRow',
          }),
          clickhouse.query({
            query: `
              SELECT
                ${bucketSql}(timestamp) AS bucket,
                action,
                count() AS cnt
              FROM firewall_events
              WHERE ${whereSql}
                AND timestamp >= now() - INTERVAL ${intervalSql}
              GROUP BY bucket, action
              ORDER BY bucket ASC
            `,
            query_params: params,
            clickhouse_settings: CH_SAFE_SETTINGS,
            format: 'JSONEachRow',
          }),
          clickhouse.query({
            query: `
              SELECT
                bot_category,
                count() AS cnt,
                countIf(action IN ('deny', 'challenge', 'rate_limit')) AS mitigated
              FROM firewall_events
              WHERE project_id = {projectId: String}
                AND timestamp >= now() - INTERVAL ${intervalSql}
              GROUP BY bot_category
              ORDER BY cnt DESC
            `,
            query_params: { projectId },
            clickhouse_settings: CH_SAFE_SETTINGS,
            format: 'JSONEachRow',
          }),
          clickhouse.query({
            query: `
              SELECT
                path,
                count() AS requests,
                countIf(action = 'allow') AS allowed,
                countIf(action IN ('deny', 'challenge', 'rate_limit')) AS blocked
              FROM firewall_events
              WHERE project_id = {projectId: String}
                AND timestamp >= now() - INTERVAL ${intervalSql}
              GROUP BY path
              ORDER BY requests DESC
              LIMIT 15
            `,
            query_params: { projectId },
            clickhouse_settings: CH_SAFE_SETTINGS,
            format: 'JSONEachRow',
          }),
          clickhouse.query({
            query: `
              SELECT
                country,
                count() AS requests,
                countIf(action IN ('deny', 'challenge', 'rate_limit')) AS blocked
              FROM firewall_events
              WHERE project_id = {projectId: String}
                AND timestamp >= now() - INTERVAL ${intervalSql}
              GROUP BY country
              ORDER BY requests DESC
              LIMIT 12
            `,
            query_params: { projectId },
            clickhouse_settings: CH_SAFE_SETTINGS,
            format: 'JSONEachRow',
          }),
          clickhouse.query({
            query: `
              SELECT
                rule_id,
                rule_name,
                action,
                count() AS hits
              FROM firewall_events
              WHERE project_id = {projectId: String}
                AND timestamp >= now() - INTERVAL ${intervalSql}
                AND rule_id != 'default'
              GROUP BY rule_id, rule_name, action
              ORDER BY hits DESC
              LIMIT 20
            `,
            query_params: { projectId },
            clickhouse_settings: CH_SAFE_SETTINGS,
            format: 'JSONEachRow',
          }),
          clickhouse.query({
            query: `
              SELECT
                timestamp,
                action,
                rule_id,
                rule_name,
                method,
                path,
                status_code,
                country,
                bot_category,
                user_agent,
                reason
              FROM firewall_events
              WHERE ${whereSql}
                AND timestamp >= now() - INTERVAL ${intervalSql}
              ORDER BY timestamp DESC
              LIMIT 40
            `,
            query_params: params,
            clickhouse_settings: CH_SAFE_SETTINGS,
            format: 'JSONEachRow',
          }),
          clickhouse.query({
            query: `
              SELECT
                ip_hash,
                any(country) AS country,
                count() AS requests,
                countIf(action IN ('deny', 'challenge', 'rate_limit')) AS blocked
              FROM firewall_events
              WHERE project_id = {projectId: String}
                AND timestamp >= now() - INTERVAL ${intervalSql}
              GROUP BY ip_hash
              ORDER BY requests DESC
              LIMIT 10
            `,
            query_params: { projectId },
            clickhouse_settings: CH_SAFE_SETTINGS,
            format: 'JSONEachRow',
          }),
          clickhouse.query({
            query: `
              SELECT
                user_agent,
                bot_category,
                count() AS requests,
                countIf(action IN ('deny', 'challenge', 'rate_limit')) AS blocked
              FROM firewall_events
              WHERE project_id = {projectId: String}
                AND timestamp >= now() - INTERVAL ${intervalSql}
              GROUP BY user_agent, bot_category
              ORDER BY requests DESC
              LIMIT 15
            `,
            query_params: { projectId },
            clickhouse_settings: CH_SAFE_SETTINGS,
            format: 'JSONEachRow',
          }),
        ]);

        let totalRows = (await totalsRes.json<any>()) as any[];
        let tsRows = (await tsRes.json<any>()) as any[];
        let botRows = (await botRes.json<any>()) as any[];
        let pathRows = (await pathRes.json<any>()) as any[];
        const countryRows = (await countryRes.json<any>()) as any[];
        const ruleRows = (await ruleRes.json<any>()) as any[];
        let recentRows = (await recentRes.json<any>()) as any[];
        const ipDigestRows = (await ipDigestRes.json<any>()) as any[];
        const uaRows = (await uaRes.json<any>()) as any[];

        let source = 'firewall_events';

        // Continuity fallback: if firewall_events is empty, derive real HTTP traffic from ClickHouse spans
        if (totalRows.length === 0) {
          const spanActionSql = `multiIf(
            status_code = 2 AND toInt32OrZero(attributes['http.status_code']) = 429, 'rate_limit',
            toInt32OrZero(attributes['http.status_code']) = 429, 'rate_limit',
            toInt32OrZero(attributes['http.status_code']) = 403, 'deny',
            'allow'
          )`;

          const spanBotSql = `multiIf(
            positionCaseInsensitive(attributes['http.user_agent'], 'Googlebot') > 0 OR positionCaseInsensitive(attributes['http.user_agent'], 'Bingbot') > 0 OR positionCaseInsensitive(attributes['http.user_agent'], 'DeployAI-Monitor') > 0 OR positionCaseInsensitive(attributes['http.user_agent'], 'Vercel') > 0, 'verified_bot',
            positionCaseInsensitive(attributes['http.user_agent'], 'curl') > 0 OR positionCaseInsensitive(attributes['http.user_agent'], 'python') > 0 OR positionCaseInsensitive(attributes['http.user_agent'], 'axios') > 0 OR attributes['http.user_agent'] = 'node', 'automation',
            positionCaseInsensitive(attributes['http.user_agent'], 'bot') > 0 OR positionCaseInsensitive(attributes['http.user_agent'], 'headless') > 0 OR positionCaseInsensitive(attributes['http.user_agent'], 'spider') > 0, 'scraper',
            attributes['http.user_agent'] != '', 'browser',
            'unknown'
          )`;

          const spanFilterConds = [
            'project_id = {projectId: String}',
            "attributes['http.method'] != ''",
            `start_time >= now() - INTERVAL ${intervalSql}`,
          ];
          if (VALID_ACTIONS.has(actionFilter)) {
            spanFilterConds.push(`${spanActionSql} = {actionFilter: String}`);
          }
          const spanWhere = spanFilterConds.join(' AND ');

          const [spTotalsRes, spTsRes, spBotRes, spPathRes, spRecentRes] = await Promise.all([
            clickhouse.query({
              query: `
                SELECT ${spanActionSql} AS action, count() AS cnt
                FROM spans
                WHERE project_id = {projectId: String}
                  AND attributes['http.method'] != ''
                  AND start_time >= now() - INTERVAL ${intervalSql}
                GROUP BY action
              `,
              query_params: { projectId },
              clickhouse_settings: CH_SAFE_SETTINGS,
              format: 'JSONEachRow',
            }),
            clickhouse.query({
              query: `
                SELECT
                  ${bucketSql}(start_time) AS bucket,
                  ${spanActionSql} AS action,
                  count() AS cnt
                FROM spans
                WHERE ${spanWhere}
                GROUP BY bucket, action
                ORDER BY bucket ASC
              `,
              query_params: params,
              clickhouse_settings: CH_SAFE_SETTINGS,
              format: 'JSONEachRow',
            }),
            clickhouse.query({
              query: `
                SELECT
                  ${spanBotSql} AS bot_category,
                  count() AS cnt,
                  countIf(${spanActionSql} IN ('deny', 'rate_limit')) AS mitigated
                FROM spans
                WHERE project_id = {projectId: String}
                  AND attributes['http.method'] != ''
                  AND start_time >= now() - INTERVAL ${intervalSql}
                GROUP BY bot_category
                ORDER BY cnt DESC
              `,
              query_params: { projectId },
              clickhouse_settings: CH_SAFE_SETTINGS,
              format: 'JSONEachRow',
            }),
            clickhouse.query({
              query: `
                SELECT
                  if(attributes['http.route'] = '', '/', attributes['http.route']) AS path,
                  count() AS requests,
                  countIf(${spanActionSql} = 'allow') AS allowed,
                  countIf(${spanActionSql} != 'allow') AS blocked
                FROM spans
                WHERE project_id = {projectId: String}
                  AND attributes['http.method'] != ''
                  AND start_time >= now() - INTERVAL ${intervalSql}
                GROUP BY path
                ORDER BY requests DESC
                LIMIT 15
              `,
              query_params: { projectId },
              clickhouse_settings: CH_SAFE_SETTINGS,
              format: 'JSONEachRow',
            }),
            clickhouse.query({
              query: `
                SELECT
                  start_time AS timestamp,
                  ${spanActionSql} AS action,
                  'http-trace' AS rule_id,
                  'HTTP Traffic' AS rule_name,
                  attributes['http.method'] AS method,
                  if(attributes['http.route'] = '', '/', attributes['http.route']) AS path,
                  toInt32OrZero(attributes['http.status_code']) AS status_code,
                  'Unknown' AS country,
                  ${spanBotSql} AS bot_category,
                  substring(attributes['http.user_agent'], 1, 96) AS user_agent,
                  'trace-span' AS reason
                FROM spans
                WHERE ${spanWhere}
                ORDER BY start_time DESC
                LIMIT 35
              `,
              query_params: params,
              clickhouse_settings: CH_SAFE_SETTINGS,
              format: 'JSONEachRow',
            }),
          ]);

          const spTotals = (await spTotalsRes.json<any>()) as any[];
          if (spTotals.length > 0) {
            source = 'spans-traffic';
            totalRows = spTotals;
            tsRows = (await spTsRes.json<any>()) as any[];
            botRows = (await spBotRes.json<any>()) as any[];
            pathRows = (await spPathRes.json<any>()) as any[];
            recentRows = (await spRecentRes.json<any>()) as any[];
          }
        }

        const totalsByAction = { allow: 0, deny: 0, challenge: 0, log: 0, rate_limit: 0 };
        for (const r of totalRows) {
          if (r.action in totalsByAction) {
            totalsByAction[r.action as keyof typeof totalsByAction] = Number(r.cnt || 0);
          }
        }

        // Fill pre-aligned time buckets
        const bucketsMap = new Map<number, any>();
        const now = Date.now();
        const d = new Date(now);
        if (windowParam === '1h') {
          d.setUTCMinutes(d.getUTCMinutes() - (d.getUTCMinutes() % 5), 0, 0);
        } else if (windowParam === '24h') {
          d.setUTCMinutes(0, 0, 0);
        } else {
          d.setUTCHours(0, 0, 0, 0);
        }
        const anchor = d.getTime();
        for (let i = numBuckets - 1; i >= 0; i--) {
          const ts = anchor - i * stepMs;
          bucketsMap.set(ts, {
            timestamp: ts,
            timestampISO: new Date(ts).toISOString(),
            allow: 0,
            deny: 0,
            challenge: 0,
            log: 0,
            rate_limit: 0,
          });
        }

        for (const r of tsRows) {
          const rawBucket = String(r.bucket || '').replace(' ', 'T');
          const tsStr = rawBucket.endsWith('Z') ? rawBucket : `${rawBucket}Z`;
          const ts = new Date(tsStr).getTime();
          if (Number.isNaN(ts)) continue;
          if (!bucketsMap.has(ts)) {
            bucketsMap.set(ts, {
              timestamp: ts,
              timestampISO: new Date(ts).toISOString(),
              allow: 0,
              deny: 0,
              challenge: 0,
              log: 0,
              rate_limit: 0,
            });
          }
          const b = bucketsMap.get(ts);
          if (r.action in b) {
            b[r.action] = Number(r.cnt || 0);
          }
        }

        const timeseries = Array.from(bucketsMap.values()).sort((a, b) => a.timestamp - b.timestamp);

        const result = {
          source,
          totalsByAction,
          timeseries,
          botBreakdown: botRows.map((r) => ({
            category: r.bot_category || 'unknown',
            count: Number(r.cnt || 0),
            mitigated: Number(r.mitigated || 0),
          })),
          topPaths: pathRows.map((r) => ({
            path: r.path || '/',
            requests: Number(r.requests || 0),
            allowed: Number(r.allowed || 0),
            blocked: Number(r.blocked || 0),
          })),
          topCountries: countryRows.map((r) => ({
            country: r.country || 'Unknown',
            requests: Number(r.requests || 0),
            blocked: Number(r.blocked || 0),
          })),
          topRules: ruleRows.map((r) => ({
            ruleId: r.rule_id,
            ruleName: r.rule_name,
            action: r.action,
            hits: Number(r.hits || 0),
          })),
          topIpDigests: ipDigestRows.map((r) => ({
            digest: String(r.ip_hash || '').trim(),
            country: r.country || 'Unknown',
            requests: Number(r.requests || 0),
            blocked: Number(r.blocked || 0),
          })),
          topUserAgents: uaRows.map((r) => ({
            userAgent: r.user_agent || 'unknown',
            botCategory: r.bot_category || 'unknown',
            requests: Number(r.requests || 0),
            blocked: Number(r.blocked || 0),
          })),
          recentEvents: recentRows.map((r) => ({
            timestamp: r.timestamp,
            action: r.action,
            ruleId: r.rule_id,
            ruleName: r.rule_name,
            method: r.method,
            path: r.path,
            statusCode: Number(r.status_code || 0),
            country: r.country || 'Unknown',
            botCategory: r.bot_category || 'unknown',
            userAgent: r.user_agent || '—',
            reason: r.reason || '—',
          })),
        };

        fwCache.set(cacheKey, result);
        return result;
      } catch (err: any) {
        req.log.warn({ err: err?.message }, 'Firewall bundle ClickHouse fallback');
        return {
          source: 'unavailable',
          totalsByAction: { allow: 0, deny: 0, challenge: 0, log: 0, rate_limit: 0 },
          timeseries: [],
          botBreakdown: [],
          topPaths: [],
          topCountries: [],
          topRules: [],
          topIpDigests: [],
          topUserAgents: [],
          recentEvents: [],
          _noData: true,
        };
      }
    })().finally(() => {
      inflightFw.delete(cacheKey);
    });

    inflightFw.set(cacheKey, promise);
    return promise;
  });
};
