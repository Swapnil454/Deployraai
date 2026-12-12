import { FastifyPluginAsync } from 'fastify';
import { verifyWebhookSecret } from '../middleware/webhook.js';
import { checkUsageCap } from '../middleware/usage-check.js';
import { logWriter } from '../writers/logs.js';
import { parseMessage, invalidatePipelineCache } from '../services/logParser.js';

export const logsRouter: FastifyPluginAsync = async (app) => {
  // Vercel log drain
  app.post('/vercel/:projectId', {
    preHandler: [verifyWebhookSecret('vercel'), checkUsageCap],
  }, async (req, reply) => {
    const { projectId } = req.params as { projectId: string };
    const lines = req.body as any[];

    // Respond immediately to prevent Vercel webhook timeout
    reply.status(202).send({ status: 'accepted' });

    // Process asynchronously in the background
    const processLogsAsync = async () => {
      try {
        const logs = lines.map(line => ({
          projectId,
          source: 'vercel',
          timestamp: new Date(line.timestamp),
          message: line.message,
          level: detectLogLevel(line.message),
          requestId: line.requestId,
          region: line.proxy?.region ?? 'unknown',
          deployId: line.deploymentId,
          raw: line,
        }));

        // Apply custom log parsing pipelines concurrently
        await Promise.all(logs.map(async (log) => {
          const attributes = await parseMessage(log.projectId, log.message);
          if (attributes) {
            (log as any).attributes = attributes;
          }
        }));

        await logWriter.write(logs);
      } catch (err: any) {
        req.log.error({ err, projectId }, '[Logs] Vercel log processing failed in background');
      }
    };

    processLogsAsync();
  });

  // Netlify log drain
  app.post('/netlify/:projectId', {
    preHandler: [verifyWebhookSecret('netlify'), checkUsageCap],
  }, async (req, reply) => {
    const { projectId } = req.params as { projectId: string };
    const payload = req.body as any;
    
    reply.status(202).send({ status: 'accepted' });

    const processLogsAsync = async () => {
      try {
        // Netlify sends different shape — normalize to same internal format
        const logs = normalizeNetlifyLogs(payload, projectId);
        await logWriter.write(logs);
      } catch (err: any) {
        req.log.error({ err, projectId }, '[Logs] Netlify log processing failed in background');
      }
    };

    processLogsAsync();
  });

  // Railway log drain
  app.post('/railway/:projectId', {
    preHandler: [verifyRailwayWebhook, checkUsageCap],
  }, async (req, reply) => {
    const { projectId } = req.params as { projectId: string };
    const payload = req.body as any[];

    // Respond immediately to prevent Railway webhook timeout
    reply.status(202).send({ status: 'accepted' });

    // Process asynchronously
    const processLogsAsync = async () => {
      try {
        const logs = payload.map(line => ({
          projectId,
          source: 'railway',
          timestamp: new Date(line.timestamp),
          message: line.message,
          level: detectLogLevel(line.message),
          requestId: null,
          region: line.attributes?.region ?? 'unknown',
          deployId: line.attributes?.deploymentId ?? 'unknown',
          raw: line,
        }));

        // Apply custom log parsing pipelines concurrently
        await Promise.all(logs.map(async (log) => {
          const attributes = await parseMessage(log.projectId, log.message);
          if (attributes) {
            (log as any).attributes = attributes;
          }
        }));

        await logWriter.write(logs);
      } catch (err: any) {
        req.log.error({ err, projectId }, '[Logs] Railway log processing failed in background');
      }
    };

    processLogsAsync();
  });

  // Internal cache invalidation when project log pipelines change
  app.post('/internal/invalidate-cache/:projectId', async (req, reply) => {
    const incomingSecret = Buffer.from(String(req.headers['x-internal-secret'] || ''));
    const expectedSecret = Buffer.from(String(process.env.INTERNAL_API_SECRET || ''));
    if (
      expectedSecret.length === 0 ||
      incomingSecret.length !== expectedSecret.length ||
      !crypto.timingSafeEqual(incomingSecret, expectedSecret)
    ) {
      return reply.status(401).send({ error: 'Unauthorized' });
    }
    const { projectId } = req.params as { projectId: string };
    invalidatePipelineCache(projectId);
    return reply.send({ success: true });
  });
};

function detectLogLevel(message: string): 'error' | 'warn' | 'info' | 'debug' {
  if (!message) return 'info';
  const lower = message.toLowerCase();
  if (lower.includes('error') || lower.includes('exception') || lower.includes('fatal')) return 'error';
  if (lower.includes('warn')) return 'warn';
  if (lower.includes('debug')) return 'debug';
  return 'info';
}

function normalizeNetlifyLogs(payload: any, projectId: string) {
  // Stub for Netlify normalization
  return [];
}

// --- Railway Integration ---

export async function registerRailwayLogDrain(
  railwayToken: string,
  serviceId: string,
  environmentId: string,
  internalProjectId: string
) {
  const res = await fetch('https://backboard.railway.app/graphql/v2', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${railwayToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: `
        mutation CreateLogDrain($input: LogDrainCreateInput!) {
          logDrainCreate(input: $input) { id }
        }
      `,
      variables: {
        input: {
          serviceId,
          environmentId,
          url: `https://ingestor.yourplatform.com/logs/railway/${internalProjectId}`,
          token: process.env.RAILWAY_WEBHOOK_SECRET,
        },
      },
    }),
  });

  const data = await res.json();
  return data.data?.logDrainCreate?.id;
}

import crypto from 'crypto';

async function verifyRailwayWebhook(req: any, reply: any) {
  const auth = req.headers['authorization'];
  const secret = Buffer.from(process.env.RAILWAY_WEBHOOK_SECRET ?? '');
  const incoming = Buffer.from(auth?.replace('Bearer ', '') ?? '');

  if (secret.length === 0 || !crypto.timingSafeEqual(secret, incoming)) {
    return reply.status(401).send({ error: 'Invalid Railway webhook secret' });
  }
}

