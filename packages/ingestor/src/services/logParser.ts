import { LRUCache } from 'lru-cache';

const GROK_PATTERNS: Record<string, string> = {
  IP: '\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}',
  IPV4: '\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}',
  WORD: '\\b\\w+\\b',
  INT: '[+-]?[0-9]+',
  NUMBER: '[+-]?\\d+(?:\\.\\d+)?',
  FLOAT: '[+-]?\\d+(?:\\.\\d+)?',
  NOTSPACE: '\\S+',
  DATA: '.*?',
  GREEDYDATA: '.*',
  UUID: '[A-Fa-f0-9]{8}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{12}',
  TIMESTAMP_ISO8601: '\\d{4}-\\d{2}-\\d{2}[T ]\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:?\\d{2})?',
  HTTPDATE: '\\d{2}/[A-Z][a-z]{2}/\\d{4}:\\d{2}:\\d{2}:\\d{2} [+-]\\d{4}',
  URIPATHPARAM: '/[A-Za-z0-9$.+!*\'(){},~:;=@#%&/?_\\-]*',
  URIPATH: '/[A-Za-z0-9$.+!*\'(){},~:;=@#%&/_\\-]*',
  URI: '[A-Za-z][A-Za-z0-9+.-]*://\\S+',
  USER: '[a-zA-Z0-9._-]+',
  USERNAME: '[a-zA-Z0-9._-]+',
  HOSTNAME: '[A-Za-z0-9._-]+',
  LOGLEVEL: '(?:DEBUG|INFO|WARN|WARNING|ERROR|FATAL|TRACE|CRITICAL|debug|info|warn|warning|error|fatal|trace|critical)',
  QUOTEDSTRING: '(?:"[^"]*"|\'[^\']*\')',
  QS: '(?:"[^"]*"|\'[^\']*\')',
};

// Compile Grok syntax (`%{TOKEN:field_name}` or `%{TOKEN}`) into native named-group RegExp
export function compileGrokToRegex(pattern: string): RegExp {
  const regexStr = pattern.replace(/%\{([A-Z0-9_]+)(?::([a-zA-Z_][a-zA-Z0-9_]*))?\}/g, (_match, token, field) => {
    const inner = GROK_PATTERNS[token] || '\\S+';
    return field ? `(?<${field}>${inner})` : `(?:${inner})`;
  });
  return new RegExp(regexStr);
}

interface PipelineRule {
  _id: string;
  name: string;
  patternType: 'regex' | 'grok';
  pattern: string;
  active: boolean;
}

interface ParsedPipeline {
  rule: PipelineRule;
  regex?: RegExp;
  grokPattern?: any;
}

const cache = new LRUCache<string, ParsedPipeline[]>({
  max: 500, // store pipelines for 500 active projects
  ttl: 1000 * 15, // 15 second TTL (+ explicit invalidation endpoint on rule changes)
});

export function invalidatePipelineCache(projectId: string): void {
  if (projectId) cache.delete(projectId);
}

// Prevent Cache Stampede: track in-flight requests to the backend
const inFlightRequests = new Map<string, Promise<ParsedPipeline[]>>();

export async function parseMessage(projectId: string, message: string): Promise<Record<string, string> | null> {
  if (!message) return null;

  // ReDoS Protection: Restrict parsing to the first 2000 characters
  // Extremely long log lines (e.g. stack traces or minified JSON) exponentially increase regex evaluation time.
  const safeMessage = message.length > 2000 ? message.substring(0, 2000) : message;

  let pipelines = cache.get(projectId);
  
  if (!pipelines) {
    if (inFlightRequests.has(projectId)) {
      // Wait for the existing request to finish instead of hammering the API
      pipelines = await inFlightRequests.get(projectId);
    } else {
      const promise = fetchPipelines(projectId);
      inFlightRequests.set(projectId, promise);
      pipelines = await promise;
      inFlightRequests.delete(projectId);
      cache.set(projectId, pipelines || []);
    }
  }

  if (!pipelines || pipelines.length === 0) return null;

  for (const p of pipelines) {
    try {
      if (p.rule.patternType === 'regex' && p.regex) {
        const match = safeMessage.match(p.regex);
        if (match && match.groups) {
          // Sanitize groups: remove undefined, convert all to string
          const sanitized: Record<string, string> = {};
          for (const [k, v] of Object.entries(match.groups)) {
            if (v !== undefined && v !== null) {
              sanitized[k] = String(v);
            }
          }
          if (Object.keys(sanitized).length > 0) return sanitized;
        }
      } else if (p.rule.patternType === 'grok' && p.regex) {
        // We compile Grok into a native Regex and use it the same way!
        const match = safeMessage.match(p.regex);
        if (match && match.groups) {
          const sanitized: Record<string, string> = {};
          for (const [k, v] of Object.entries(match.groups)) {
            if (v !== undefined && v !== null) {
              sanitized[k] = String(v);
            }
          }
          if (Object.keys(sanitized).length > 0) return sanitized;
        }
      }
    } catch (err) {
      // Ignore parsing errors (e.g. timeout or mismatch) and try next pipeline
      continue;
    }
  }

  return null; // no pipelines matched
}

async function fetchPipelines(projectId: string): Promise<ParsedPipeline[]> {
  try {
    const baseUrl = process.env.INTERNAL_API_URL || process.env.API_URL || process.env.SERVER_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
    const url = `${baseUrl}/api/internal/projects/${projectId}/log-pipelines`;
    const secret = process.env.INTERNAL_API_SECRET || '';

    const res = await fetch(url, {
      headers: {
        'x-internal-secret': secret,
      },
    });

    if (!res.ok) {
      return [];
    }

    const rules: PipelineRule[] = await res.json();
    
    // Pre-compile regex and grok patterns
    const parsed: ParsedPipeline[] = [];
    for (const rule of rules) {
      try {
        if (rule.patternType === 'regex') {
          parsed.push({
            rule,
            regex: new RegExp(rule.pattern)
          });
        } else if (rule.patternType === 'grok') {
          parsed.push({
            rule,
            regex: compileGrokToRegex(rule.pattern)
          });
        }
      } catch (err) {
        console.warn(`[LogParser] Failed to compile pattern for pipeline ${rule.name}:`, err);
      }
    }

    return parsed;
  } catch (err) {
    console.error(`[LogParser] Error fetching pipelines for ${projectId}:`, err);
    return [];
  }
}
