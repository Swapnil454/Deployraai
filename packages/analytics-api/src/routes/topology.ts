import { FastifyPluginAsync } from 'fastify';
import { clickhouse } from '../clickhouse.js';
import { db } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const topologyCache = new Map<string, { data: any; expiresAt: number }>();
const pendingTopologyRequests = new Map<string, Promise<any>>();
const TOPOLOGY_CACHE_TTL_MS = 15_000;

async function computeTopology(projectId: string, log: any) {
  const nodesMap = new Map<
    string,
    { id: string; type: string; reqCount: number; errCount: number; totalLatency: number }
  >();

  // 1. Fetch active service nodes from ClickHouse spans (24h window for low-traffic services)
  try {
    const nodesQuery = `
      SELECT 
        coalesce(nullIf(attributes['service.name'], ''), 'service') as service_name,
        COUNT(*) as request_count,
        avg(duration_ms) as avg_latency_ms,
        sum(if(status_code = 2, 1, 0)) / max2(COUNT(*), 1) as error_rate
      FROM spans
      WHERE project_id = {projectId: String} 
        AND start_time > now() - INTERVAL 24 HOUR
      GROUP BY service_name
    `;

    const nodesResult = await clickhouse.query({
      query: nodesQuery,
      query_params: { projectId },
      format: 'JSONEachRow',
    });
    const nodeRows = await nodesResult.json<any>();

    for (const row of nodeRows) {
      const svcId = String(row.service_name || 'service');
      nodesMap.set(svcId, {
        id: svcId,
        type: 'service',
        reqCount: Number(row.request_count || 0),
        errCount: Number(row.request_count || 0) * Number(row.error_rate || 0),
        totalLatency: Number(row.request_count || 0) * Number(row.avg_latency_ms || 0),
      });
    }
  } catch (spansErr: any) {
    log.warn({ err: spansErr?.message }, 'Topology spans query skipped/failed');
  }

  // 2. Fetch pre-aggregated edges from topology_edges_1m if available
  const edges = [];
  try {
    const query = `
      SELECT 
        source, 
        target,
        any(target_type) as target_type,
        sum(request_count) as req_count,
        sum(error_count) / max2(req_count, 1) as error_rate,
        sum(total_duration_ms) / max2(req_count, 1) as avg_latency_ms
      FROM topology_edges_1m
      WHERE project_id = {projectId: String}
        AND bucket >= now() - INTERVAL 24 HOUR
      GROUP BY source, target
    `;

    const result = await clickhouse.query({
      query,
      query_params: { projectId },
      format: 'JSONEachRow',
    });
    const rows = await result.json<any>();

    for (const row of rows) {
      const sourceId = row.source;
      const targetId = row.target;
      const targetType = row.target_type || 'service';

      if (!nodesMap.has(targetId)) {
        nodesMap.set(targetId, {
          id: targetId,
          type: targetType,
          reqCount: 0,
          errCount: 0,
          totalLatency: 0,
        });
      }

      if (targetType === 'database') {
        const node = nodesMap.get(targetId)!;
        node.type = 'database';
        node.reqCount += Number(row.req_count || 0);
        node.errCount += Number(row.req_count || 0) * Number(row.error_rate || 0);
        node.totalLatency += Number(row.req_count || 0) * Number(row.avg_latency_ms || 0);
      }

      if (!nodesMap.has(sourceId)) {
        nodesMap.set(sourceId, {
          id: sourceId,
          type: 'service',
          reqCount: Number(row.req_count || 0),
          errCount: Number(row.req_count || 0) * Number(row.error_rate || 0),
          totalLatency: Number(row.req_count || 0) * Number(row.avg_latency_ms || 0),
        });
      }

      edges.push({
        id: `${sourceId}-${targetId}`,
        source: sourceId,
        target: targetId,
        data: {
          requestCount: Number(row.req_count || 0),
          errorRate: Number(row.error_rate || 0),
          avgLatency: Number(row.avg_latency_ms || 0),
        },
      });
    }
  } catch (edgesErr: any) {
    log.warn({ err: edgesErr?.message }, 'Topology edges query skipped/failed');
  }

  // 3. Fallback for frontend SPAs (Postgres rum_events) & clean connection edges
  try {
    const [projRes, rumRes] = await Promise.all([
      db.query('SELECT name FROM projects WHERE id::text = $1 LIMIT 1', [projectId]),
      db.query(
        'SELECT COUNT(*)::int AS cnt, COALESCE(SUM(error_count), 0)::int AS errs FROM rum_events WHERE project_id = $1',
        [projectId]
      ),
    ]);
    const rumCnt = Number(rumRes.rows?.[0]?.cnt || 0);
    const rumErrs = Number(rumRes.rows?.[0]?.errs || 0);
    if (rumCnt > 0) {
      const frontendLabel = projRes.rows?.[0]?.name
        ? `${projRes.rows[0].name} (Browser SPA)`
        : 'Browser SPA';
      if (!nodesMap.has(frontendLabel)) {
        nodesMap.set(frontendLabel, {
          id: frontendLabel,
          type: 'frontend',
          reqCount: rumCnt,
          errCount: rumErrs,
          totalLatency: 0,
        });
      }
      for (const [nodeId, nodeVal] of nodesMap.entries()) {
        if (nodeVal.type === 'service' && nodeId !== frontendLabel) {
          edges.push({
            id: `${frontendLabel}-${nodeId}`,
            source: frontendLabel,
            target: nodeId,
            data: {
              requestCount: nodeVal.reqCount,
              errorRate: nodeVal.reqCount > 0 ? nodeVal.errCount / nodeVal.reqCount : 0,
              avgLatency: nodeVal.reqCount > 0 ? nodeVal.totalLatency / nodeVal.reqCount : 0,
            },
          });
        }
      }
    }
  } catch (pgErr: any) {
    log.warn({ err: pgErr?.message }, 'Topology Postgres RUM fallback failed');
  }

  const nodes = Array.from(nodesMap.values()).map((n) => ({
    id: n.id,
    type: 'serviceNode',
    data: {
      label: n.id,
      serviceType: n.type,
      errorRate: n.reqCount > 0 ? n.errCount / n.reqCount : 0,
      avgLatency: n.reqCount > 0 ? n.totalLatency / n.reqCount : 0,
      requestCount: n.reqCount,
    },
  }));

  return { nodes, edges };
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
