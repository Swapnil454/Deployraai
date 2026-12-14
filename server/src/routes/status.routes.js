import express from 'express';
import { getPublicStatus, getUptimeHistory } from '../controllers/status.controller.js';
import { publicReadLimiter } from '../middleware/rateLimit.middleware.js';

const router = express.Router();

router.get('/:identifier', publicReadLimiter, getPublicStatus);
router.get('/:identifier/history', publicReadLimiter, getUptimeHistory);

export default router;
