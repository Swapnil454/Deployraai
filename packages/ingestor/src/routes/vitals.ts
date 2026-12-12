import { FastifyPluginAsync } from 'fastify';
import { LRUCache } from 'lru-cache';
import { db } from '../db.js';
import { redis } from '../redis.js';
import {
  extractCountryFromHeaders,
  sanitizeVitalSample,
  webVitalsWriter,
  type WebVitalRecord,
} from '../writers/web-vitals.js';

const NEGATIVE_SENTINEL = '__INVALID__';
const PROJECT_KEY_REGEX = /^[a-zA-Z0-9_.:-]{8,128}$/;

const validProjectsCache = new LRUCache<string, string>({
  max: 10000,
  ttl: 60_000,
});

async function resolvePublicProjectId(candidate: string): Promise<string | null> {
  const key = candidate.trim();
  if (!key || !PROJECT_KEY_REGEX.test(key)) return null;

  const cached = validProjectsCache.get(key);
  if (cached) {
    return cached === NEGATIVE_SENTINEL ? null : cached;
  }

  try {
    const redisHit = await redis.get(`token:public:${key}`);
    if (redisHit) {
      validProjectsCache.set(key, redisHit);
      return redisHit;
    }
  } catch {}

  try {
    const res = await db.query(
      'SELECT id FROM projects WHERE id::text = $1 OR rum_write_key = $1 LIMIT 1',
      [key]
    );
    if (res.rows.length > 0) {
      const resolved = String(res.rows[0].id);
      validProjectsCache.set(key, resolved);
      try {
        await redis.set(`token:public:${key}`, resolved, 'EX', 300);
      } catch {}
      return resolved;
    }
    // Negative cache invalid keys for 30s to mitigate cache-penetration DB floods
    validProjectsCache.set(key, NEGATIVE_SENTINEL, { ttl: 30_000 });
  } catch (err: any) {
    console.error('[Vitals] Project verification DB error:', err?.message);
  }
  return null;
}

export const vitalsRouter: FastifyPluginAsync = async (app) => {
  app.post(
    '/',
    {
      bodyLimit: 256 * 1024,
      config: {
        rateLimit: {
          max: 300,
          timeWindow: '1 minute',
        },
      },
    },
    async (req, reply) => {
      let payload: any = req.body;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return reply.status(400).send({ error: 'Invalid JSON payload' });
        }
      } else if (Buffer.isBuffer(payload)) {
        try {
          payload = JSON.parse(payload.toString('utf8'));
        } catch {
          return reply.status(400).send({ error: 'Invalid buffer payload' });
        }
      }

      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return reply.status(400).send({ error: 'Invalid payload structure' });
      }

      const queryObj = (req.query || {}) as Record<string, any>;
      const headerProject =
        req.headers['x-tracepilot-project-id'] ||
        req.headers['x-rum-key'] ||
        req.headers['x-yourplatform-project'];

      const authBearer =
        typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')
          ? req.headers.authorization.slice(7).trim()
          : '';

      const queryProject =
        typeof queryObj.projectId === 'string'
          ? queryObj.projectId
          : typeof queryObj.key === 'string'
            ? queryObj.key
            : '';

      const bodyProject = typeof payload.projectId === 'string' ? payload.projectId : '';

      const candidateProject = String(
        (Array.isArray(headerProject) ? headerProject[0] : headerProject) ||
          queryProject ||
          bodyProject ||
          authBearer ||
          ''
      ).trim();

      if (!candidateProject) {
        return reply.status(401).send({ error: 'Missing projectId' });
      }

      const projectId = await resolvePublicProjectId(candidateProject);
      if (!projectId) {
        return reply.status(401).send({ error: 'Unregistered projectId' });
      }

      const rawSamples = Array.isArray(payload.samples)
        ? payload.samples.slice(0, 30)
        : payload.name && payload.value !== undefined
          ? [payload]
          : [];

      if (rawSamples.length === 0) {
        return reply.status(400).send({ error: 'No vital samples supplied' });
      }

      const userAgent = String(req.headers['user-agent'] || '');
      const country = extractCountryFromHeaders(req.headers as Record<string, any>);
      const deployId =
        typeof payload.deployId === 'string'
          ? payload.deployId
          : typeof req.headers['x-deploy-id'] === 'string'
            ? req.headers['x-deploy-id']
            : 'unknown';
      const environment = typeof payload.environment === 'string' ? payload.environment : 'production';
      const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId : '';

      const records: WebVitalRecord[] = [];
      for (const s of rawSamples) {
        const normalized = sanitizeVitalSample(s, {
          projectId,
          deployId,
          environment,
          sessionId,
          userAgent,
          country,
        });
        if (normalized) records.push(normalized);
      }

      if (records.length > 0) {
        webVitalsWriter.write(records);
      }

      return reply.status(202).send({ ok: true, accepted: records.length });
    }
  );
};
