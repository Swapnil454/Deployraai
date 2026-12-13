import express from 'express';
import axios from 'axios';
import rateLimit from 'express-rate-limit';
import { requireAuth, verifyProjectOwnership } from '../middleware/auth.middleware.js';
import Project from '../models/Project.js';
import { enrichTopologyWithHiddenConnections } from '../services/observability/topologyDiscovery.service.js';
import { BoundedCache } from '../utils/BoundedCache.js';

const router = express.Router();
const vitalsProjectCache = new BoundedCache(5000);
const VITALS_INVALID_SENTINEL = Object.freeze({ invalid: true });

const vitalsRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180, // 180 batched vital beacons/min per IP (~5,400 samples/min max)
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many telemetry beacons; slow down.' },
});
let ANALYTICS_API_URL = process.env.ANALYTICS_API_URL || 'http://localhost:4318';
let INGESTOR_URL = process.env.INGESTOR_URL || 'http://localhost:4317';

// If deployed on Render and they mistakenly pointed the URLs to the main Express app, force localhost since we now auto-spawn them.
if (ANALYTICS_API_URL.includes(process.env.RENDER_EXTERNAL_URL || 'deployraai.onrender.com')) {
  ANALYTICS_API_URL = 'http://localhost:4318';
}
if (INGESTOR_URL.includes(process.env.RENDER_EXTERNAL_URL || 'deployraai.onrender.com')) {
  INGESTOR_URL = 'http://localhost:4317';
}

// Hand off /api/observability/projects/* (e.g. logPipelinesRoutes mounted later in app.js)
// so this router's catch-all proxy does not intercept project-scoped Express routes.
router.use('/projects', (_req, _res, next) => next('router'));

// Unauthenticated Trace Ingestion Endpoint
// The tracepilot SDK sends POST to /api/observability/traces/v1/traces
router.post('/traces/v1/traces', async (req, res) => {
  try {
    console.log("Observability Proxy received headers:", req.headers);
    let authHeader = req.headers.authorization || '';
    
    // Fallback to x-tracepilot-project-id for frontend React SDK
    if (!authHeader && req.headers['x-tracepilot-project-id']) {
      authHeader = `Bearer ${req.headers['x-tracepilot-project-id']}`;
    }
    
    // If tracepilot sends the service name, resolve it to the project's JWT token
    if (authHeader.startsWith('Bearer ')) {
      const possibleName = authHeader.replace('Bearer ', '').trim();
      const project = await Project.findOne({ repoName: possibleName });
      if (project?.analytics?.trackingId) {
        authHeader = `Bearer ${project.analytics.trackingId}`;
      }
    }

    const targetUrl = `${INGESTOR_URL}/v1/traces`;
    const response = await axios({
      method: req.method,
      url: targetUrl,
      data: req.body,
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
        ...(req.headers['user-agent'] ? { 'user-agent': String(req.headers['user-agent']) } : {}),
        ...(req.headers['cf-ipcountry'] ? { 'cf-ipcountry': String(req.headers['cf-ipcountry']) } : {}),
        ...(req.headers['x-vercel-ip-country'] ? { 'x-vercel-ip-country': String(req.headers['x-vercel-ip-country']) } : {}),
        ...(req.headers['x-country'] ? { 'x-country': String(req.headers['x-country']) } : {}),
      },
      timeout: 5000,
    });
    res.status(response.status).send(response.data);
  } catch (error) {
    console.error('Ingestion API Error:', error.message);
    res.status(error.response?.status || 502).json(error.response?.data || { error: 'Ingestion failed' });
  }
});

// Unauthenticated Metrics Ingestion Endpoint
router.post('/traces/v1/metrics', async (req, res) => {
  try {
    let authHeader = req.headers.authorization || '';
    
    if (authHeader.startsWith('Bearer ')) {
      const possibleName = authHeader.replace('Bearer ', '').trim();
      const project = await Project.findOne({ repoName: possibleName });
      if (project?.analytics?.trackingId) {
        authHeader = `Bearer ${project.analytics.trackingId}`;
      }
    }

    const targetUrl = `${INGESTOR_URL}/v1/metrics`;
    const response = await axios({
      method: req.method,
      url: targetUrl,
      data: req.body,
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      timeout: 5000,
    });
    res.status(response.status).send(response.data);
  } catch (error) {
    console.error('Metrics Ingestion API Error:', error.message);
    res.status(error.response?.status || 502).json(error.response?.data || { error: 'Metrics Ingestion failed' });
  }
});

// Unauthenticated RUM Ingestion Endpoint
router.post(['/rum/v1/rum', '/traces/v1/rum'], async (req, res) => {
  try {
    let authHeader = req.headers.authorization || '';
    
    // If tracepilot sends the service name, resolve it to the project's JWT token
    if (authHeader.startsWith('Bearer ')) {
      const possibleName = authHeader.replace('Bearer ', '').trim();
      const project = await Project.findOne({ repoName: possibleName });
      if (project?.analytics?.trackingId) {
        authHeader = `Bearer ${project.analytics.trackingId}`;
      }
    }

    const targetUrl = `${INGESTOR_URL}/v1/rum`;
    const response = await axios({
      method: req.method,
      url: targetUrl,
      data: req.body,
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      timeout: 5000,
    });
    res.status(response.status).send(response.data);
  } catch (error) {
    console.error('RUM Ingestion API Error:', error.message);
    res.status(error.response?.status || 502).json(error.response?.data || { error: 'RUM Ingestion failed' });
  }
});

// Unauthenticated Speed Insights Vitals Endpoint (supports navigator.sendBeacon text/plain & JSON)
router.options(['/vitals', '/v1/vitals', '/rum/v1/vitals', '/traces/v1/vitals'], (_req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-tracepilot-project-id, x-deploy-id, x-rum-key');
  res.status(204).end();
});

router.post(
  ['/vitals', '/v1/vitals', '/rum/v1/vitals', '/traces/v1/vitals'],
  vitalsRateLimiter,
  express.text({ type: 'text/plain', limit: '256kb' }),
  async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      let bodyObj = req.body;
      if (typeof bodyObj === 'string') {
        try {
          bodyObj = JSON.parse(bodyObj);
        } catch {
          return res.status(400).json({ error: 'Invalid vitals payload' });
        }
      }

      if (!bodyObj || typeof bodyObj !== 'object' || Array.isArray(bodyObj)) {
        return res.status(400).json({ error: 'Invalid vitals payload structure' });
      }

      // Cap sample array before forwarding to Ingestor
      if (Array.isArray(bodyObj.samples) && bodyObj.samples.length > 30) {
        bodyObj = { ...bodyObj, samples: bodyObj.samples.slice(0, 30) };
      }

      const rawProject =
        (typeof req.headers['x-tracepilot-project-id'] === 'string' && req.headers['x-tracepilot-project-id']) ||
        (typeof req.headers['x-rum-key'] === 'string' && req.headers['x-rum-key']) ||
        (typeof req.query.projectId === 'string' && req.query.projectId) ||
        (typeof req.query.key === 'string' && req.query.key) ||
        (typeof bodyObj?.projectId === 'string' && bodyObj.projectId) ||
        '';

      let effectiveProjectId = rawProject.trim();
      if (!effectiveProjectId || !/^[a-zA-Z0-9_.:-]{8,128}$/.test(effectiveProjectId)) {
        return res.status(401).json({ error: 'Missing or invalid projectId' });
      }

      let authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';

      // Bounded cache lookup eliminates per-beacon MongoDB queries under traffic spikes
      let resolvedProj = vitalsProjectCache.get(effectiveProjectId);
      if (!resolvedProj) {
        const projectDoc = await Project.findOne({
          $or: [
            ...(effectiveProjectId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: effectiveProjectId }] : []),
            { slug: effectiveProjectId },
            { 'analytics.rumWriteKey': effectiveProjectId },
          ],
        })
          .select('_id analytics.trackingId')
          .lean()
          .catch(() => null);

        if (!projectDoc) {
          vitalsProjectCache.set(effectiveProjectId, VITALS_INVALID_SENTINEL, 30_000);
          return res.status(401).json({ error: 'Unregistered project identifier' });
        }

        resolvedProj = {
          id: projectDoc._id.toString(),
          trackingId: projectDoc.analytics?.trackingId || '',
        };
        vitalsProjectCache.set(effectiveProjectId, resolvedProj, 60_000);
      }

      if (resolvedProj === VITALS_INVALID_SENTINEL) {
        return res.status(401).json({ error: 'Unregistered project identifier' });
      }

      effectiveProjectId = resolvedProj.id;
      if (!authHeader && resolvedProj.trackingId) {
        authHeader = `Bearer ${resolvedProj.trackingId}`;
      }

      const forwardHeaders = {
        'Content-Type': 'application/json',
        ...(authHeader ? { Authorization: authHeader } : {}),
        'x-tracepilot-project-id': effectiveProjectId,
        ...(req.headers['user-agent'] ? { 'user-agent': String(req.headers['user-agent']) } : {}),
        ...(req.headers['cf-ipcountry'] ? { 'cf-ipcountry': String(req.headers['cf-ipcountry']) } : {}),
        ...(req.headers['x-vercel-ip-country'] ? { 'x-vercel-ip-country': String(req.headers['x-vercel-ip-country']) } : {}),
        ...(req.headers['x-country'] ? { 'x-country': String(req.headers['x-country']) } : {}),
        ...(req.headers['x-deploy-id'] ? { 'x-deploy-id': String(req.headers['x-deploy-id']) } : {}),
      };

      const qs = `?projectId=${encodeURIComponent(effectiveProjectId)}`;
      let response;
      try {
        response = await axios({
          method: 'POST',
          url: `${INGESTOR_URL}/v1/vitals${qs}`,
          data: bodyObj,
          headers: forwardHeaders,
          timeout: 5000,
        });
      } catch (firstErr) {
        if (firstErr?.response?.status === 401) {
          const fullProjectDoc = await Project.findById(effectiveProjectId).catch(() => null);
          if (fullProjectDoc) {
            const { syncProjectToPostgres } = await import('../utils/postgresSync.js');
            await syncProjectToPostgres(fullProjectDoc);
            response = await axios({
              method: 'POST',
              url: `${INGESTOR_URL}/v1/vitals${qs}`,
              data: bodyObj,
              headers: forwardHeaders,
              timeout: 5000,
            });
          } else {
            throw firstErr;
          }
        } else {
          throw firstErr;
        }
      }
      res.status(response.status).json(response.data);
    } catch (error) {
      console.error('Speed Insights Vitals Proxy Error:', error.message);
      res.status(error.response?.status || 502).json({ error: 'Vitals ingestion failed' });
    }
  }
);

// Unauthenticated Firewall Telemetry Ingestion Endpoint (forwards to embedded ingestor + self-heals Postgres sync)
router.post(
  '/firewall',
  vitalsRateLimiter,
  express.text({ type: ['text/plain', 'application/json'], limit: '256kb' }),
  async (req, res) => {
    try {
      let bodyObj = req.body;
      if (typeof bodyObj === 'string') {
        try {
          bodyObj = JSON.parse(bodyObj);
        } catch {
          return res.status(400).json({ error: 'Invalid firewall payload' });
        }
      }
      if (!bodyObj || typeof bodyObj !== 'object' || Array.isArray(bodyObj)) {
        return res.status(400).json({ error: 'Invalid firewall payload structure' });
      }
      if (Array.isArray(bodyObj.events) && bodyObj.events.length > 50) {
        bodyObj = { ...bodyObj, events: bodyObj.events.slice(0, 50) };
      }

      const rawProject =
        (typeof req.headers['x-tracepilot-project-id'] === 'string' && req.headers['x-tracepilot-project-id']) ||
        (typeof req.query.projectId === 'string' && req.query.projectId) ||
        (typeof bodyObj.projectId === 'string' && bodyObj.projectId) ||
        '';
      const candidate = rawProject.trim();
      if (!candidate || !/^[a-zA-Z0-9_.:-]{8,128}$/.test(candidate)) {
        return res.status(401).json({ error: 'Missing or invalid projectId' });
      }

      let resolvedProj = vitalsProjectCache.get(candidate);
      if (!resolvedProj) {
        const projectDoc = await Project.findOne({
          $or: [
            ...(candidate.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: candidate }] : []),
            { slug: candidate },
            { 'analytics.rumWriteKey': candidate },
          ],
        })
          .select('_id analytics.trackingId')
          .lean()
          .catch(() => null);

        if (!projectDoc) {
          vitalsProjectCache.set(candidate, VITALS_INVALID_SENTINEL, 30_000);
          return res.status(401).json({ error: 'Unregistered project identifier' });
        }
        resolvedProj = {
          id: projectDoc._id.toString(),
          trackingId: projectDoc.analytics?.trackingId || '',
        };
        vitalsProjectCache.set(candidate, resolvedProj, 60_000);
      }

      if (resolvedProj === VITALS_INVALID_SENTINEL) {
        return res.status(401).json({ error: 'Unregistered project identifier' });
      }

      const effectiveProjectId = resolvedProj.id;
      const forwardHeaders = {
        'Content-Type': 'application/json',
        'x-tracepilot-project-id': effectiveProjectId,
        ...(req.headers['user-agent'] ? { 'user-agent': String(req.headers['user-agent']) } : {}),
        ...(req.headers['cf-ipcountry'] ? { 'cf-ipcountry': String(req.headers['cf-ipcountry']) } : {}),
        ...(req.headers['x-vercel-ip-country'] ? { 'x-vercel-ip-country': String(req.headers['x-vercel-ip-country']) } : {}),
        ...(req.headers['x-country'] ? { 'x-country': String(req.headers['x-country']) } : {}),
        ...(req.headers['x-forwarded-for'] ? { 'x-forwarded-for': String(req.headers['x-forwarded-for']) } : {}),
      };

      const targetUrl = `${INGESTOR_URL}/v1/firewall?projectId=${encodeURIComponent(effectiveProjectId)}`;
      let response;
      try {
        response = await axios.post(targetUrl, bodyObj, { headers: forwardHeaders, timeout: 4500 });
      } catch (firstErr) {
        if (firstErr?.response?.status === 401) {
          const fullProjectDoc = await Project.findById(effectiveProjectId).catch(() => null);
          if (fullProjectDoc) {
            const { syncProjectToPostgres } = await import('../utils/postgresSync.js');
            await syncProjectToPostgres(fullProjectDoc);
            response = await axios.post(targetUrl, bodyObj, { headers: forwardHeaders, timeout: 4500 });
          } else {
            throw firstErr;
          }
        } else {
          throw firstErr;
        }
      }
      return res.status(response.status).json(response.data);
    } catch (error) {
      console.error('Firewall Ingestion Proxy Error:', error.message);
      return res.status(error.response?.status || 502).json({ error: 'Firewall ingestion failed' });
    }
  }
);

// Unauthenticated Profiles Ingestion Endpoint (supports binary pprof AND browser/Python JSON samples)
router.post('/profiles/v1/profiles', express.raw({ type: ['application/octet-stream', 'application/x-protobuf'], limit: '20mb' }), async (req, res) => {
  try {
    let authHeader = req.headers.authorization || '';
    const rawProjectId =
      req.headers['x-project-id'] ||
      req.headers['x-tracepilot-project-id'] ||
      req.body?.projectId;
    let projectDoc = null;

    if (rawProjectId) {
      const pidStr = String(rawProjectId).trim();
      projectDoc = await Project.findById(pidStr).catch(() => null);
      if (!projectDoc) {
        projectDoc = await Project.findOne({ $or: [{ slug: pidStr }, { 'analytics.rumWriteKey': pidStr }] }).catch(() => null);
      }
      if (!authHeader && projectDoc?.analytics?.trackingId) {
        authHeader = `Bearer ${projectDoc.analytics.trackingId}`;
      }
    }

    const effectiveProjectId = projectDoc?._id?.toString() || rawProjectId;
    const contentType = req.headers['content-type'] || 'application/octet-stream';
    const forwardedContentType = contentType.includes('json')
      ? 'application/json'
      : contentType.includes('x-protobuf')
        ? 'application/x-protobuf'
        : 'application/octet-stream';
    const targetUrl = `${INGESTOR_URL}/v1/profiles`;

    const forwardHeaders = {
      ...(authHeader ? { Authorization: authHeader } : {}),
      ...(effectiveProjectId ? { 'x-tracepilot-project-id': String(effectiveProjectId) } : {}),
      'x-service-name': req.headers['x-service-name'] || req.body?.serviceName || '',
      'x-profile-type': req.headers['x-profile-type'] || req.body?.profileType || 'cpu',
      'Content-Type': forwardedContentType,
    };

    let response;
    try {
      response = await axios({
        method: req.method,
        url: targetUrl,
        data: req.body,
        headers: forwardHeaders,
        timeout: 15000,
        responseType: 'arraybuffer'
      });
    } catch (firstErr) {
      if (firstErr?.response?.status === 401 && projectDoc) {
        const { syncProjectToPostgres } = await import('../utils/postgresSync.js');
        await syncProjectToPostgres(projectDoc);
        response = await axios({
          method: req.method,
          url: targetUrl,
          data: req.body,
          headers: forwardHeaders,
          timeout: 15000,
          responseType: 'arraybuffer'
        });
      } else {
        throw firstErr;
      }
    }
    res.status(response.status).send(response.data);
  } catch (error) {
    console.error('[Proxy] Profiles Ingestion API Error:', error.message);
    let errPayload = { error: 'Profiles Ingestion failed' };
    try {
      if (error.response?.data) errPayload = JSON.parse(Buffer.from(error.response.data).toString());
    } catch {}
    res.status(error.response?.status || 502).json(errPayload);
  }
});

import cors from 'cors';

// Apply auth middleware to all OTHER routes (dashboard fetch)
router.use(cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true
}));
router.use(requireAuth);

// Deep Enriched Service Topology: combines ClickHouse runtime traces/external calls
// with MongoDB env config, repository SDK/endpoint scan, and active monitors.
router.get('/topology', verifyProjectOwnership, async (req, res) => {
  try {
    const projectId = String(req.query.projectId || '');
    const forceRefresh = req.query.refresh === '1';
    const cookieName = process.env.COOKIE_NAME || 'deployai_token';
    const cookieToken = req.cookies?.[cookieName];

    let baseTopology = { nodes: [], edges: [] };
    try {
      const response = await axios.get(`${ANALYTICS_API_URL}/topology`, {
        params: req.query,
        headers: {
          Authorization: cookieToken ? `Bearer ${cookieToken}` : (req.headers.authorization || ''),
        },
        timeout: 20000,
      });
      baseTopology = response.data || { nodes: [], edges: [] };
    } catch (analyticsErr) {
      console.warn('[Topology] analytics-api unreachable, falling back to static discovery:', analyticsErr.message);
    }

    const enriched = await enrichTopologyWithHiddenConnections(projectId, baseTopology, {
      forceRefresh,
    });
    res.json(enriched);
  } catch (error) {
    console.error('[Topology] Enriched topology failed:', error.message);
    res.status(500).json({ error: 'Failed to generate topology' });
  }
});

// Catch-all proxy route
router.use('/', verifyProjectOwnership, async (req, res) => {
  try {
    const targetUrl = `${ANALYTICS_API_URL}${req.path}`;
    
    // Server auth uses HTTP-only cookies, but analytics-api expects Authorization: Bearer <token>.
    // Re-package the verified cookie JWT as a Bearer header for the internal service call.
    const cookieName = process.env.COOKIE_NAME || 'deployai_token';
    const cookieToken = req.cookies?.[cookieName];
    const response = await axios({
      method: req.method,
      url: targetUrl,
      params: req.query,
      data: req.body,
      headers: {
        Authorization: cookieToken ? `Bearer ${cookieToken}` : (req.headers.authorization || ''),
      },
      responseType: 'stream',
      decompress: false,
      timeout: 30000, // 30s — prevent hanging if analytics-api is slow
    });

    // Pass through status and headers
    res.status(response.status);
    for (const [key, value] of Object.entries(response.headers)) {
      // Don't set transfer-encoding chunked manually as Node handles it
      if (key.toLowerCase() !== 'transfer-encoding') {
        res.setHeader(key, value);
      }
    }

    // Pipe the binary stream directly back to the client to avoid holding JSON in memory
    response.data.pipe(res);
  } catch (error) {
    if (error.response && error.response.data && typeof error.response.data.pipe === 'function') {
      res.status(error.response.status);
      error.response.data.pipe(res);
    } else {
      console.error('Analytics API Proxy Error:', error.message);
      res.status(502).json({ error: 'Bad Gateway: Analytics API is unreachable' });
    }
  }
});

export default router;
