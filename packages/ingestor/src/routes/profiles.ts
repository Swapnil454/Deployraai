import { FastifyInstance } from 'fastify';
import { parsePprof } from '../utils/pprof-parser.js';
import { validateProjectToken } from '../middleware/auth.js';
import { checkUsageCap } from '../middleware/usage-check.js';
import { profileWriter, ProfileRecord } from '../writers/profiles.js';

export async function profilesRouter(app: FastifyInstance) {
  const handler = async (req: any, reply: any) => {
    console.log('[Ingestor] Received profiles payload:', {
      projectId: req.auth?.projectId,
      serviceName: req.headers['x-service-name'],
      profileType: req.headers['x-profile-type'],
      contentLength: req.headers['content-length']
    });
    const { projectId } = req.auth;
    let bodyObj = req.body as any;
    if (Buffer.isBuffer(bodyObj) && bodyObj.length > 0 && bodyObj[0] === 0x7b /* '{' */) {
      try {
        bodyObj = JSON.parse(bodyObj.toString('utf8'));
      } catch {}
    }
    const isJsonPayload = !Buffer.isBuffer(bodyObj) && bodyObj && typeof bodyObj === 'object' && Array.isArray(bodyObj.samples);

    const serviceName = String(req.headers['x-service-name'] || bodyObj?.serviceName || 'unknown');
    const rawType = String(req.headers['x-profile-type'] || bodyObj?.profileType || 'cpu').toLowerCase();
    const profileType = rawType === 'memory' ? 'memory' : 'cpu';

    if (isJsonPayload) {
      const samples = bodyObj.samples.slice(0, 5000);
      if (samples.length === 0) {
        return reply.status(202).send({ status: 'accepted', ingested: 0 });
      }
      const timestamp = new Date();
      const records: ProfileRecord[] = [];
      for (const s of samples) {
        const frames = (Array.isArray(s?.stackTrace)
          ? s.stackTrace.map((f: any) => String(f || '').replace(/;/g, ':').trim())
          : typeof s?.stackTrace === 'string'
            ? s.stackTrace.split(';').map((f: string) => f.trim())
            : []
        ).filter(Boolean);
        const value = Math.max(0, Math.round(Number(s?.value || 0)));
        if (frames.length > 0 && value > 0) {
          records.push({
            projectId,
            serviceName,
            profileType,
            timestamp,
            stackTrace: frames.join(';'),
            value,
          });
        }
      }
      if (records.length > 0) {
        profileWriter.write(records).catch((err) => req.log.error({ err }, '[Profiles] JSON write failed'));
      }
      return reply.status(202).send({ status: 'accepted', ingested: records.length });
    }

    const buffer = req.body as Buffer;
    if (!buffer || !Buffer.isBuffer(buffer)) {
      console.error('[Ingestor] Bad request: body is not a pprof buffer or JSON samples payload', typeof req.body);
      return reply.status(400).send({ error: 'Body must be a valid pprof protobuf buffer or JSON { samples } payload' });
    }

    // Defer the heavy CPU parsing and DB formatting to a microtask 
    // so we can respond instantly to the telemetry SDK.
    const processProfilesAsync = async () => {
      try {
        // 1. Parse the pprof protobuf into flattened samples
        let parsedSamples = await parsePprof(buffer);
        if (parsedSamples.length === 0) return;

        // 2. Prepare ProfileRecords
        const timestamp = new Date(); // Standardize timestamp per payload flush
        const records: ProfileRecord[] = parsedSamples.map(s => ({
          projectId,
          serviceName,
          profileType,
          timestamp,
          stackTrace: s.stackTrace.join(';'),
          value: s.value
        }));

        // 3. Hand off to the buffered async writer
        await profileWriter.write(records);
      } catch (err: any) {
        req.log.error({ err, projectId }, '[Profiles] Failed to parse and buffer profile payload');
      }
    };

    // Fire and forget
    processProfilesAsync();

    // 4. Return immediately to prevent SDK connection timeouts
    return reply.status(202).send({ status: 'accepted' });
  };

  app.post('/', { preHandler: [validateProjectToken, checkUsageCap] }, handler);
}

