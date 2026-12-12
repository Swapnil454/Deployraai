import { FastifyPluginAsync } from 'fastify';
import { clickhouse } from '../clickhouse.js';

function getGroupExpression(groupBy: string, table: 'infra' | 'spans'): string {
  if (table === 'infra') {
    switch (groupBy) {
      case 'host_name':
        return "coalesce(nullIf(host_name, ''), nullIf(k8s_pod_name, ''), nullIf(attributes['service.name'], ''), 'unknown')";
      case 'container_name':
        return "coalesce(nullIf(container_name, ''), nullIf(attributes['service.name'], ''), nullIf(k8s_pod_name, ''), nullIf(host_name, ''), 'node-runtime')";
      case 'k8s_namespace_name':
        return "coalesce(nullIf(k8s_namespace_name, ''), nullIf(attributes['deployment.environment'], ''), 'production')";
      case 'k8s_pod_name':
      default:
        return "coalesce(nullIf(k8s_pod_name, ''), nullIf(host_name, ''), nullIf(attributes['service.name'], ''), 'unknown')";
    }
  }

  switch (groupBy) {
    case 'container_name':
      return "coalesce(nullIf(attributes['container.name'], ''), nullIf(attributes['service.name'], ''), nullIf(attributes['host.name'], ''), 'unknown')";
    case 'k8s_namespace_name':
      return "coalesce(nullIf(attributes['k8s.namespace.name'], ''), nullIf(attributes['deployment.environment'], ''), 'production')";
    case 'k8s_pod_name':
      return "coalesce(nullIf(attributes['k8s.pod.name'], ''), nullIf(attributes['host.name'], ''), nullIf(attributes['service.name'], ''), 'unknown')";
    case 'host_name':
    default:
      return "coalesce(nullIf(attributes['host.name'], ''), nullIf(attributes['k8s.pod.name'], ''), nullIf(attributes['service.name'], ''), 'unknown')";
  }
}

export const infrastructureRouter: FastifyPluginAsync = async (app) => {
  app.get('/metrics', async (req, reply) => {
    const query = req.query as any;
    const { projectId } = query;

    const startTs = parseInt(query.start, 10);
    const endTs = parseInt(query.end, 10) || Date.now();
    const metrics: string[] = query.metrics
      ? String(query.metrics).split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const groupBy = String(query.groupBy || 'k8s_pod_name');

    if (!projectId) {
      return reply.code(400).send({ error: 'projectId query parameter is required' });
    }
    if (!startTs || isNaN(startTs)) {
      return reply.code(400).send({ error: 'start timestamp required' });
    }
    if (metrics.length === 0) {
      return reply.code(400).send({ error: 'metrics parameter required (e.g. system.cpu.utilization)' });
    }

    const windowMs = Math.max(60_000, endTs - startTs);
    const intervalSql =
      windowMs > 72 * 3600_000
        ? 'INTERVAL 1 hour'
        : windowMs > 12 * 3600_000
          ? 'INTERVAL 5 minute'
          : 'INTERVAL 1 minute';

    const allowedGroupBy = ['host_name', 'k8s_pod_name', 'k8s_namespace_name', 'container_name'];
    const safeGroupBy = allowedGroupBy.includes(groupBy) ? groupBy : 'k8s_pod_name';
    const infraGroupExpr = getGroupExpression(safeGroupBy, 'infra');
    const spanGroupExpr = getGroupExpression(safeGroupBy, 'spans');

    const rawMetrics = metrics.filter((m) => m !== 'http.throughput');

    try {
      let data: any[] = [];

      if (rawMetrics.length > 0) {
        const chQuery = `
          SELECT
            toStartOfInterval(timestamp, ${intervalSql}) AS time,
            metric_name,
            ${infraGroupExpr} AS group_val,
            multiIf(
              metric_name = 'system.cpu.utilization' AND countIf(attributes['system.cpu.state'] = 'idle') > 0,
              greatest(0.0, 1.0 - avgIf(value, attributes['system.cpu.state'] = 'idle')),
              metric_name IN ('system.memory.usage', 'system.memory.utilization') AND countIf(attributes['system.memory.state'] = 'used') > 0,
              avgIf(value, attributes['system.memory.state'] = 'used'),
              avg(value)
            ) AS avg_value,
            multiIf(
              metric_name IN ('system.memory.usage', 'system.memory.utilization') AND countIf(attributes['system.memory.state'] = 'used') > 0,
              maxIf(value, attributes['system.memory.state'] = 'used'),
              max(value)
            ) AS max_value
          FROM infrastructure_metrics
          WHERE project_id = {projectId:String}
            AND timestamp >= toDateTime64({start:UInt64}/1000, 3)
            AND timestamp <= toDateTime64({end:UInt64}/1000, 3)
            AND metric_name IN ({metrics:Array(String)})
          GROUP BY time, metric_name, group_val
          ORDER BY time ASC
        `;

        const result = await clickhouse.query({
          query: chQuery,
          format: 'JSONEachRow',
          query_params: {
            projectId,
            start: startTs,
            end: endTs,
            metrics: rawMetrics,
          },
        });
        data = await result.json<any[]>();

        // Fallback to rollup table only if raw table is empty for >24h range (e.g., past 7d raw TTL)
        if (data.length === 0 && startTs < Date.now() - 24 * 60 * 60 * 1000) {
          const rollupQuery = `
            SELECT
              toStartOfInterval(minute, ${intervalSql}) AS time,
              metric_name,
              ${infraGroupExpr} AS group_val,
              avgMerge(avg_value) AS avg_value,
              maxMerge(max_value) AS max_value
            FROM infrastructure_metrics_1m
            WHERE project_id = {projectId:String}
              AND minute >= toDateTime({start:UInt64}/1000)
              AND minute <= toDateTime({end:UInt64}/1000)
              AND metric_name IN ({metrics:Array(String)})
            GROUP BY time, metric_name, group_val
            ORDER BY time ASC
          `;
          const rollupRes = await clickhouse.query({
            query: rollupQuery,
            format: 'JSONEachRow',
            query_params: { projectId, start: startTs, end: endTs, metrics: rawMetrics },
          });
          data = await rollupRes.json<any[]>();
        }
      }

      if (metrics.includes('http.throughput')) {
        const spanQuery = `
          SELECT
            toStartOfInterval(start_time, ${intervalSql}) AS time,
            'http.throughput' AS metric_name,
            ${spanGroupExpr} AS group_val,
            count() AS avg_value,
            count() AS max_value
          FROM spans
          WHERE project_id = {projectId:String}
            AND start_time >= toDateTime64({start:UInt64}/1000, 3)
            AND start_time <= toDateTime64({end:UInt64}/1000, 3)
            AND mapContains(attributes, 'http.method')
          GROUP BY time, group_val
          ORDER BY time ASC
        `;
        try {
          const spanResult = await clickhouse.query({
            query: spanQuery,
            format: 'JSONEachRow',
            query_params: { projectId, start: startTs, end: endTs },
          });
          const spanData = await spanResult.json<any[]>();
          data = data.concat(spanData);
        } catch (e) {
          req.log.error(e, 'Failed to query HTTP throughput');
        }
      }

      return reply.send({ success: true, data, source: 'raw' });
    } catch (err: any) {
      req.log.warn({ err: err?.message }, 'Failed to query infrastructure metrics from ClickHouse, returning empty fallback');
      return reply.send({ success: true, data: [], source: 'raw', _noData: true });
    }
  });

  // Live Node/Replica Inventory & Summary KPIs for Infrastructure page
  app.get('/summary', async (req, reply) => {
    const query = req.query as any;
    const { projectId } = query;
    const startTs = parseInt(query.start, 10) || (Date.now() - 24 * 60 * 60 * 1000);
    const endTs = parseInt(query.end, 10) || Date.now();

    if (!projectId) {
      return reply.code(400).send({ error: 'projectId query parameter is required' });
    }

    try {
      const nodeQuery = `
        SELECT
          coalesce(nullIf(k8s_pod_name, ''), nullIf(host_name, ''), 'unknown') AS node_id,
          any(host_name) AS host_label,
          any(attributes['service.name']) AS service_name,
          any(attributes['process.runtime.name']) AS runtime_name,
          any(attributes['process.runtime.version']) AS runtime_version,
          any(attributes['host.arch']) AS host_arch,
          any(attributes['deployment.environment']) AS environment,
          any(attributes['process.pid']) AS pid,
          max(timestamp) AS last_seen,
          greatest(0.0, 1.0 - avgIf(value, metric_name = 'system.cpu.utilization' AND attributes['system.cpu.state'] = 'idle')) * 100.0 AS avg_cpu_pct,
          avgIf(value, metric_name = 'process.cpu.utilization') * 100.0 AS process_cpu_pct,
          avgIf(value, metric_name = 'system.memory.utilization' AND attributes['system.memory.state'] = 'used') * 100.0 AS mem_used_pct,
          avgIf(value, metric_name = 'system.memory.usage' AND attributes['system.memory.state'] = 'used') / 1073741824.0 AS mem_used_gb,
          avgIf(value, metric_name = 'process.memory.usage') / 1048576.0 AS process_rss_mb,
          maxIf(value, metric_name = 'system.network.io') / 1048576.0 AS network_io_mb,
          sumIf(value, metric_name IN ('system.network.errors', 'system.network.dropped')) AS network_errors
        FROM infrastructure_metrics
        WHERE project_id = {projectId:String}
          AND timestamp >= toDateTime64({start:UInt64}/1000, 3)
          AND timestamp <= toDateTime64({end:UInt64}/1000, 3)
        GROUP BY node_id
        ORDER BY last_seen DESC
        LIMIT 25
      `;

      const [nodesRes, reqRes] = await Promise.all([
        clickhouse.query({
          query: nodeQuery,
          format: 'JSONEachRow',
          query_params: { projectId, start: startTs, end: endTs },
        }).then((r) => r.json<any[]>()),
        clickhouse.query({
          query: `
            SELECT count() AS total_requests
            FROM spans
            WHERE project_id = {projectId:String}
              AND start_time >= toDateTime64({start:UInt64}/1000, 3)
              AND start_time <= toDateTime64({end:UInt64}/1000, 3)
              AND mapContains(attributes, 'http.method')
          `,
          format: 'JSONEachRow',
          query_params: { projectId, start: startTs, end: endTs },
        }).then((r) => r.json<any[]>()),
      ]);

      return reply.send({
        success: true,
        nodes: (nodesRes as any[]).map((n) => ({ ...n, host_name: n.host_label })),
        totalHttpRequests: Number((reqRes as any[])?.[0]?.total_requests || 0),
      });
    } catch (err: any) {
      req.log.warn({ err: err?.message }, 'Failed to query infrastructure summary');
      return reply.send({ success: true, nodes: [], totalHttpRequests: 0, _noData: true });
    }
  });
};
