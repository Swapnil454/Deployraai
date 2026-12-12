import { FastifyPluginAsync } from 'fastify';
import { validateProjectToken } from '../middleware/auth.js';
import { checkUsageCap } from '../middleware/usage-check.js';
import { parseOTLPSpans } from '../parsers/otlp.js';
import { decodeOTLPTracesBuffer } from '../parsers/otlp-proto.js';
import { spanWriter } from '../writers/spans.js';
import {
  extractCountryFromHeaders,
  sanitizeVitalSample,
  webVitalsWriter,
  type WebVitalRecord,
} from '../writers/web-vitals.js';
import { deobfuscateStackTrace, looksMinified } from '../utils/deobfuscate.js';
import { evaluateAlertsForIssues } from '../services/alertEvaluator.js';
import { queueUpsertIssues } from '../services/issueService.js';

let pendingDeobfuscations = 0;

export const tracesRouter: FastifyPluginAsync = async (app) => {
  app.post('/', {
    bodyLimit: 2 * 1024 * 1024,
    preHandler: [validateProjectToken, checkUsageCap],
  }, async (req, reply) => {
    const { projectId, deployId } = (req as any).auth;

    // OTEL sends protobuf or JSON — decode protobuf transparently when Buffer arrives
    let body = req.body as any;
    if (Buffer.isBuffer(body)) {
      try {
        body = JSON.parse(body.toString('utf8'));
      } catch {
        try {
          body = decodeOTLPTracesBuffer(body);
        } catch (decodeErr: any) {
          req.log.warn({ err: decodeErr?.message }, 'Failed to decode OTLP trace protobuf payload');
          return reply.status(400).send({ error: 'Invalid OTLP trace payload' });
        }
      }
    }
    const spans = parseOTLPSpans(body, { projectId, deployId });

    // Dual-write any browser 'web-vitals' spans into dedicated Speed Insights table
    const uaHeader = String(req.headers['user-agent'] || '');
    const countryHeader = extractCountryFromHeaders(req.headers as Record<string, any>);
    const vitalRecords: WebVitalRecord[] = [];
    for (const s of spans) {
      if (s.name === 'web-vitals' && s.attributes?.['web.vital.name']) {
        const normalized = sanitizeVitalSample(
          {
            name: s.attributes['web.vital.name'],
            value: s.attributes['web.vital.value'],
            rating: s.attributes['web.vital.rating'],
            route: s.attributes['http.route'],
            deviceHint: s.attributes['device.type'],
            connection: s.attributes['network.effective_type'],
            navigationType: s.attributes['navigation.type'],
            attribution: s.attributes['web.vital.attribution'] || '',
            ts: s.startTime.getTime(),
          },
          {
            projectId,
            deployId,
            environment: String(s.attributes['deployment.environment'] || 'production'),
            sessionId: String(s.attributes['session_id'] || ''),
            userAgent: uaHeader,
            country: countryHeader,
          }
        );
        if (normalized) vitalRecords.push(normalized);
      }
    }
    if (vitalRecords.length > 0) {
      webVitalsWriter.write(vitalRecords);
    }

    // Deobfuscate error spans ASYNCHRONOUSLY — don't await in the write path
    const processSpansAsync = async () => {
      // Load shedding: if too many deobfuscations are pending, skip parsing and write raw spans
      if (pendingDeobfuscations > 10000) {
        req.log.warn('Load shedding active: skipping deobfuscation for incoming traces');
        return spans;
      }

      pendingDeobfuscations += spans.length;
      try {
        const results = [];
        const CHUNK_SIZE = 50;
        for (let i = 0; i < spans.length; i += CHUNK_SIZE) {
          const chunk = spans.slice(i, i + CHUNK_SIZE);
          const processedChunk = await Promise.all(chunk.map(async (span) => {
            // 2 is STATUS_CODE_ERROR in OTLP
            if (span.statusCode !== 2) return span;

            const rawTrace = span.attributes?.['exception.stacktrace'];
            if (!rawTrace || typeof rawTrace !== 'string' || !looksMinified(rawTrace)) return span;

            const { deobfuscated, status } = await deobfuscateStackTrace(rawTrace, projectId, deployId)
              .catch((err) => {
                req.log.error({ err }, 'Failed to deobfuscate trace');
                return { deobfuscated: rawTrace, status: 'parse_failed' }; // Fallback to raw trace
              });

            return {
              ...span,
              attributes: {
                ...span.attributes,
                'exception.stacktrace': rawTrace, // Keep original
                'exception.deobfuscated_stacktrace': deobfuscated,
                'tracepilot.deobfuscation.status': status,
                'tracepilot.deploy_id': deployId,
              },
            };
          }));
          results.push(...processedChunk);
        }
        return results;
      } finally {
        pendingDeobfuscations -= spans.length;
      }
    };

    const enrichedSpansPromise = processSpansAsync();

    // Write to DB asynchronously — don't make the SDK wait
    enrichedSpansPromise.then(enrichedSpans => {
      spanWriter.write(enrichedSpans).catch(err => {
        req.log.error({ err }, 'Failed to write spans');
      });

      // Fire and forget issue & alert evaluation
      queueUpsertIssues(enrichedSpans)
        .then((issues) => {
          if (issues && issues.length > 0) {
            return evaluateAlertsForIssues(enrichedSpans, issues);
          }
        })
        .catch((err) => {
          req.log.error({ err }, 'Issue and alert pipeline failed');
        });
    }).catch(err => {
      // In case Promise.all fails entirely, though it shouldn't due to the catch above
      spanWriter.write(spans).catch(e => req.log.error({ err: e }, 'Failed to write raw spans fallback'));
    });

    // Respond immediately — 202 Accepted
    reply.status(202).send({ accepted: spans.length });
  });
};
