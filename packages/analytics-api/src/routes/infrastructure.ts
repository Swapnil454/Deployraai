import { FastifyPluginAsync } from 'fastify';
import { clickhouse } from '../clickhouse.js';

export const infrastructureRouter: FastifyPluginAsync = async (app) => {
  app.get('/metrics', async (req, reply) => {
    const query = req.query as any;
    const { projectId } = query;

    const startTs = parseInt(query.start, 10);
    const endTs = parseInt(query.end, 10) || Date.now();
    const metrics = query.metrics ? query.metrics.split(',') : [];
    const groupBy = query.groupBy || 'k8s_pod_name'; // e.g. host_name, k8s_pod_name, container_name

    if (!projectId) {
      return reply.code(400).send({ error: 'projectId query parameter is required' });
    }
    if (!startTs || isNaN(startTs)) {
      return reply.code(400).send({ error: 'start timestamp required' });
    }
    if (metrics.length === 0) {
      return reply.code(400).send({ error: 'metrics parameter required (e.g. system.cpu.utilization)' });
    }

    // Dynamic routing: < 24h uses raw table, > 24h uses rollup table
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const useRollup = startTs < (Date.now() - ONE_DAY_MS);

    // Validate groupBy to prevent SQL injection
    const allowedGroupBy = ['host_name', 'k8s_pod_name', 'k8s_namespace_name', 'container_name'];
    const safeGroupBy = allowedGroupBy.includes(groupBy) ? groupBy : 'k8s_pod_name';

    try {
      let chQuery = '';
      
      if (useRollup) {
        chQuery = `
          SELECT 
            toStartOfInterval(minute, INTERVAL 1 minute) as time,
            metric_name,
            ${safeGroupBy} as group_val,
            avgMerge(avg_value) as avg_value,
            maxMerge(max_value) as max_value
          FROM infrastructure_metrics_1m
          WHERE project_id = {projectId:String}
            AND minute >= toDateTime({start:UInt64}/1000)
            AND minute <= toDateTime({end:UInt64}/1000)
            AND metric_name IN ({metrics:Array(String)})
          GROUP BY time, metric_name, group_val
          ORDER BY time ASC
        `;
      } else {
        chQuery = `
          SELECT 
            toStartOfInterval(timestamp, INTERVAL 1 minute) as time,
            metric_name,
            ${safeGroupBy} as group_val,
            avg(value) as avg_value,
            max(value) as max_value
          FROM infrastructure_metrics
          WHERE project_id = {projectId:String}
            AND timestamp >= toDateTime64({start:UInt64}/1000, 3)
            AND timestamp <= toDateTime64({end:UInt64}/1000, 3)
            AND metric_name IN ({metrics:Array(String)})
          GROUP BY time, metric_name, group_val
          ORDER BY time ASC
        `;
      }

      const result = await clickhouse.query({
        query: chQuery,
        format: 'JSONEachRow',
        query_params: {
          projectId,
          start: startTs,
          end: endTs,
          metrics
        }
      });

      let data = await (result.json() as Promise<any[]>);

      if (metrics.includes('http.throughput')) {
        const spanQuery = `
          SELECT 
            toStartOfInterval(start_time, INTERVAL 1 minute) as time,
            'http.throughput' as metric_name,
            attributes['host.name'] as group_val,
            count() as avg_value,
            count() as max_value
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
            query_params: { projectId, start: startTs, end: endTs }
          });
          const spanData = await (spanResult.json() as Promise<any[]>);
          // If group_val is empty, fallback to unknown
          spanData.forEach(d => { if (!d.group_val) d.group_val = 'unknown'; });
          data = data.concat(spanData);
        } catch (e) {
          req.log.error(e, 'Failed to query HTTP throughput');
        }
      }

      return reply.send({ success: true, data, source: useRollup ? 'rollup' : 'raw' });
    } catch (err: any) {
      req.log.warn({ err: err?.message }, 'Failed to query infrastructure metrics from ClickHouse, returning empty fallback');
      return reply.send({ success: true, data: [], source: useRollup ? 'rollup' : 'raw', _noData: true });
    }
  });
};
