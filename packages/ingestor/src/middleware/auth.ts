import { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { db } from '../db.js';
import { redis } from '../redis.js';

const pendingValidations = new Map<string, Promise<boolean>>();

export async function validateProjectToken(req: FastifyRequest, reply: FastifyReply) {
  const authHeader = req.headers.authorization;
  const rawPublicHeader =
    req.headers['x-tracepilot-project-id'] ||
    req.headers['x-rum-key'] ||
    req.headers['x-yourplatform-project'];
  const publicToken = Array.isArray(rawPublicHeader) ? rawPublicHeader[0] : rawPublicHeader;

  // SMOKE_TEST_TOKEN is strictly disabled in production to prevent unauthorized ingest.
  // It is only allowed in non-production environments for integration/smoke tests.
  if (authHeader === 'Bearer SMOKE_TEST_TOKEN') {
    if (process.env.NODE_ENV === 'production') {
      reply.status(401).send({ error: 'Smoke test tokens are disabled in production' });
      return;
    }
    (req as any).auth = { projectId: '6a2a42c1fda511a6d5eaa129', deployId: 'smoke' };
    return;
  }

  // Browser / React SPA path: allow public project ID or rum_write_key via x-tracepilot-project-id / x-rum-key
  if (!authHeader?.startsWith('Bearer ') && publicToken && typeof publicToken === 'string') {
    const cleanToken = publicToken.trim();
    if (!cleanToken) {
      reply.status(401).send({ error: 'Missing or invalid project token' });
      return;
    }
    try {
      const cacheKey = `token:public:${cleanToken}`;
      let resolvedId: string | null = null;
      try {
        resolvedId = await redis.get(cacheKey);
      } catch {}

      if (!resolvedId) {
        const res = await db.query(
          'SELECT id FROM projects WHERE id::text = $1 OR rum_write_key = $1 LIMIT 1',
          [cleanToken]
        );
        if (res.rows.length === 0) {
          reply.status(401).send({ error: 'Invalid or unregistered project token' });
          return;
        }
        resolvedId = String(res.rows[0].id);
        try {
          await redis.set(cacheKey, resolvedId, 'EX', 300);
        } catch {}
      }

      const deployHeader = req.headers['x-deploy-id'];
      (req as any).auth = {
        projectId: resolvedId,
        deployId: (Array.isArray(deployHeader) ? deployHeader[0] : deployHeader) || 'browser-spa',
      };
      return;
    } catch (err: any) {
      console.error('Public project token validation error:', err?.message);
      reply.status(401).send({ error: 'Invalid project token' });
      return;
    }
  }

  if (!authHeader?.startsWith('Bearer ')) {
    reply.status(401).send({ error: 'Missing or invalid Authorization header' });
    return;
  }

  try {
    const token = authHeader.slice(7).trim();
    const payload = jwt.decode(token) as any;

    // Fallback: if Authorization contains a raw project ID or rum_write_key (instead of a signed JWT)
    if (!payload || !payload.projectId) {
      const candidateKey = (publicToken && typeof publicToken === 'string' && publicToken.trim()) || token;
      if (candidateKey) {
        const cacheKey = `token:public:${candidateKey}`;
        let resolvedId: string | null = null;
        try {
          resolvedId = await redis.get(cacheKey);
        } catch {}

        if (!resolvedId) {
          const res = await db.query(
            'SELECT id FROM projects WHERE id::text = $1 OR rum_write_key = $1 LIMIT 1',
            [candidateKey]
          );
          if (res.rows.length > 0) {
            resolvedId = String(res.rows[0].id);
            try {
              await redis.set(cacheKey, resolvedId, 'EX', 300);
            } catch {}
          }
        }

        if (resolvedId) {
          const deployHeader = req.headers['x-deploy-id'] || req.headers['x-yourplatform-deploy'];
          (req as any).auth = {
            projectId: resolvedId,
            deployId: (Array.isArray(deployHeader) ? deployHeader[0] : deployHeader) || 'sdk-runtime',
          };
          return;
        }
      }

      reply.status(401).send({ error: 'Malformed token' });
      return;
    }
    
    let cached: string | null = null;
    try {
      // Check Redis Cache to avoid expensive bcrypt.compare on every request
      const cacheKey = `token:valid:${payload.projectId}`;
      cached = await redis.get(cacheKey);
    } catch (redisErr) {
      // Ignore Redis connection errors so we can fallback to the database
      console.warn("Redis cache unavailable for token validation:", redisErr.message);
    }

    if (!cached) {
      let isValid = false;
      const memoKey = `${payload.projectId}:${token}`;
      
      if (pendingValidations.has(memoKey)) {
        isValid = await pendingValidations.get(memoKey)!;
      } else {
        const validationPromise = (async () => {
          try {
            const res = await db.query('SELECT id, token_hash, rum_write_key FROM projects WHERE id = $1', [payload.projectId]);
            if (res.rows.length === 0) return false;
            const row = res.rows[0];
            if (row.token_hash && row.token_hash !== 'disabled' && (await bcrypt.compare(token, row.token_hash))) {
              return true;
            }
            if (publicToken && typeof publicToken === 'string') {
              const cleanPub = publicToken.trim();
              if (cleanPub === String(row.id) || (row.rum_write_key && cleanPub === row.rum_write_key)) {
                return true;
              }
            }
            return false;
          } finally {
            pendingValidations.delete(memoKey);
          }
        })();
        
        pendingValidations.set(memoKey, validationPromise);
        isValid = await validationPromise;
      }

      if (!isValid) {
        reply.status(401).send({ error: 'Token has been revoked or is invalid' });
        return;
      }

      // Cache the validation success for 5 minutes
      try {
        const cacheKey = `token:valid:${payload.projectId}`;
        await redis.set(cacheKey, '1', 'EX', 300);
      } catch (e) {}
    }

    // Attach auth context
    (req as any).auth = {
      projectId: payload.projectId,
      deployId: 'dynamic-deploy-id' // Could be extracted from headers if SDK passes it
    };
  } catch (err) {
    console.error("Token validation error:", err.message);
    reply.status(401).send({ error: 'Invalid or expired token' });
    return;
  }
}
