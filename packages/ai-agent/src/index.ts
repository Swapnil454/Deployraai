import Fastify from 'fastify';
import { Redis } from 'ioredis';
import rateLimit from '@fastify/rate-limit';
import { aiRouter } from './routes/ai.js';
import { githubRouter } from './routes/github.js';

const app = Fastify({ logger: true, trustProxy: true });

export const redis = process.env.REDIS_URL ? new Redis(process.env.REDIS_URL) : undefined;

app.register(rateLimit, {
  max: 30,
  timeWindow: '1 minute',
  keyGenerator: (req) => req.ip
});

app.register(aiRouter, { prefix: '/ai' });
app.register(githubRouter, { prefix: '/github' });

app.get('/health', { config: { rateLimit: false } }, async () => ({ status: 'ok', service: 'ai-agent', uptime: process.uptime(), timestamp: new Date().toISOString() }));
app.get('/health-1', { config: { rateLimit: false } }, async () => ({ status: 'ok', service: 'ai-agent', endpoint: 'health-1', uptime: process.uptime(), timestamp: new Date().toISOString() }));
app.get('/health-2', { config: { rateLimit: false } }, async () => ({ status: 'ok', service: 'ai-agent', endpoint: 'health-2', uptime: process.uptime(), timestamp: new Date().toISOString() }));
app.get('/health-3', { config: { rateLimit: false } }, async () => ({ status: 'ok', service: 'ai-agent' }));

const start = async () => {
  try {
    const port = process.env.PORT ? parseInt(process.env.PORT) : 4319;
    await app.listen({ port, host: '0.0.0.0' });
    console.log(`AI Agent running on port ${port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
