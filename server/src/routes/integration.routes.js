import express from 'express';
import { 
  getIntegrationStatus,
  connectProvider,
  callbackProvider,
  disconnectProvider,
  connectApiKey,
  getCloudflareZones
} from '../controllers/integration.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { sensitiveIntegrationLimiter } from '../middleware/rateLimit.middleware.js';

const router = express.Router();

router.use(requireAuth);

router.get('/status', getIntegrationStatus);

router.get('/cloudflare/zones', getCloudflareZones);

// API Key specific (Render, Railway)
router.post('/:provider/connect-api-key', sensitiveIntegrationLimiter, connectApiKey);

// Generic OAuth routes for vercel, netlify, railway
router.get('/:provider/connect', sensitiveIntegrationLimiter, connectProvider);
router.get('/:provider/callback', sensitiveIntegrationLimiter, callbackProvider);
router.post('/:provider/disconnect', sensitiveIntegrationLimiter, disconnectProvider);

export default router;
