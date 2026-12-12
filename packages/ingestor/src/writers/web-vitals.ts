import { clickhouse } from '../clickhouse.js';

export type VitalMetricName = 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';

export interface WebVitalRecord {
  project_id: string;
  deploy_id: string;
  environment: string;
  route: string;
  metric: VitalMetricName;
  value: number;
  rating: 'good' | 'needs-improvement' | 'poor';
  device: 'desktop' | 'mobile' | 'tablet';
  os: string;
  browser: string;
  country: string;
  connection: string;
  navigation_type: string;
  attribution: string;
  session_id: string;
  timestamp: number;
}

const VALID_METRICS = new Set(['LCP', 'INP', 'CLS', 'FCP', 'TTFB']);

function stripUnsafeChars(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F<>`"'\\]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function computeVitalRating(
  metric: VitalMetricName,
  value: number
): 'good' | 'needs-improvement' | 'poor' {
  if (metric === 'LCP') return value <= 2500 ? 'good' : value <= 4000 ? 'needs-improvement' : 'poor';
  if (metric === 'INP') return value <= 200 ? 'good' : value <= 500 ? 'needs-improvement' : 'poor';
  if (metric === 'CLS') return value <= 0.1 ? 'good' : value <= 0.25 ? 'needs-improvement' : 'poor';
  if (metric === 'FCP') return value <= 1800 ? 'good' : value <= 3000 ? 'needs-improvement' : 'poor';
  if (metric === 'TTFB') return value <= 800 ? 'good' : value <= 1800 ? 'needs-improvement' : 'poor';
  return 'good';
}

export function classifyUserAgent(ua: string = '', deviceHint?: string): {
  device: 'desktop' | 'mobile' | 'tablet';
  os: string;
  browser: string;
} {
  const safeUa = String(ua || '').slice(0, 512);
  let device: 'desktop' | 'mobile' | 'tablet' = 'desktop';
  if (/iPad|Tablet|PlayBook|Silk/i.test(safeUa)) {
    device = 'tablet';
  } else if (/Mobi|Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(safeUa)) {
    device = 'mobile';
  } else if (deviceHint === 'mobile' || deviceHint === 'tablet' || deviceHint === 'desktop') {
    device = deviceHint;
  }

  let os = 'Other';
  if (/Windows NT/i.test(safeUa)) os = 'Windows';
  else if (/iPhone|iPad|iPod/i.test(safeUa)) os = 'iOS';
  else if (/Android/i.test(safeUa)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(safeUa)) os = 'macOS';
  else if (/CrOS/i.test(safeUa)) os = 'ChromeOS';
  else if (/Linux/i.test(safeUa)) os = 'Linux';

  let browser = 'Other';
  if (/Edg\//i.test(safeUa)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(safeUa)) browser = 'Opera';
  else if (/Chrome\/|CriOS\//i.test(safeUa) && !/Edg\//i.test(safeUa)) browser = 'Chrome';
  else if (/Firefox\/|FxiOS\//i.test(safeUa)) browser = 'Firefox';
  else if (/Safari\//i.test(safeUa) && !/Chrome\/|CriOS\//i.test(safeUa)) browser = 'Safari';

  return { device, os, browser };
}

export function extractCountryFromHeaders(headers: Record<string, any>): string {
  const candidates = [
    headers['cf-ipcountry'],
    headers['x-vercel-ip-country'],
    headers['cloudfront-viewer-country'],
    headers['x-appengine-country'],
    headers['x-geo-country'],
    headers['x-country'],
  ];
  for (const val of candidates) {
    if (!val) continue;
    const str = String(Array.isArray(val) ? val[0] : val).trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(str) && str !== 'XX' && str !== 'T1') {
      return str;
    }
  }
  return 'Unknown';
}

// Collapse dynamic IDs/UUIDs/tokens to protect ClickHouse LowCardinality dictionary bounds
export function normalizeRoutePath(rawRoute: any): string {
  const cleaned = stripUnsafeChars(typeof rawRoute === 'string' ? rawRoute : '/', 256)
    .split('?')[0]
    .split('#')[0]
    .trim();
  if (!cleaned) return '/';

  const withSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  const segments = withSlash
    .split('/')
    .slice(0, 12)
    .map((seg) => {
      if (!seg) return '';
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg)) return '[id]';
      if (/^[0-9a-f]{24}$/i.test(seg)) return '[id]';
      if (/^\d{4,}$/.test(seg)) return '[id]';
      if (seg.length > 48) return '[slug]';
      return seg;
    });

  return segments.join('/').replace(/\/{2,}/g, '/') || '/';
}

export function sanitizeVitalSample(
  raw: any,
  ctx: {
    projectId: string;
    deployId: string;
    environment: string;
    sessionId: string;
    userAgent: string;
    country: string;
  }
): WebVitalRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const metric = String(raw.name || raw.metric || '').toUpperCase() as VitalMetricName;
  if (!VALID_METRICS.has(metric)) return null;

  const numVal = Number(raw.value);
  if (!Number.isFinite(numVal) || numVal < 0) return null;
  if (metric === 'CLS' && numVal > 50) return null;
  if (metric !== 'CLS' && numVal > 600000) return null;

  const uaMeta = classifyUserAgent(ctx.userAgent, typeof raw.deviceHint === 'string' ? raw.deviceHint : undefined);
  const tsNum = Number(raw.ts);
  const now = Date.now();
  const timestamp =
    Number.isFinite(tsNum) && tsNum > now - 7 * 86400_000 && tsNum < now + 60_000
      ? Math.round(tsNum)
      : now;

  const rawEnv = String(raw.environment || ctx.environment || 'production').toLowerCase();
  const environment = rawEnv === 'preview' ? 'preview' : 'production';

  return {
    project_id: stripUnsafeChars(ctx.projectId, 64),
    deploy_id: stripUnsafeChars(ctx.deployId || 'unknown', 128) || 'unknown',
    environment,
    route: normalizeRoutePath(raw.route),
    metric,
    value: numVal,
    rating: computeVitalRating(metric, numVal),
    device: uaMeta.device,
    os: uaMeta.os,
    browser: uaMeta.browser,
    country: ctx.country || 'Unknown',
    connection: stripUnsafeChars(String(raw.connection || 'unknown').toLowerCase(), 24) || 'unknown',
    navigation_type: stripUnsafeChars(String(raw.navigationType || 'navigate').toLowerCase(), 32) || 'navigate',
    attribution: stripUnsafeChars(raw.attribution, 180),
    session_id: stripUnsafeChars(ctx.sessionId, 96),
    timestamp,
  };
}

class WebVitalsWriter {
  private buffer: WebVitalRecord[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private readonly BATCH_SIZE = 1000;
  private readonly MAX_BUFFER = 50000;
  private readonly FLUSH_INTERVAL_MS = 2000;
  private isFlushing = false;
  private retryCount = 0;

  write(records: WebVitalRecord[]): void {
    if (!records || records.length === 0) return;

    if (this.buffer.length >= this.MAX_BUFFER) {
      console.warn('[WebVitalsWriter] Load shedding: Buffer exceeded 50,000 samples, dropping incoming batch.');
      return;
    }

    this.buffer.push(...records);

    if (this.buffer.length >= this.BATCH_SIZE) {
      this.flush().catch((err) => console.error('[WebVitalsWriter] Unhandled flush error:', err));
    } else if (!this.flushTimer) {
      this.flushTimer = setTimeout(
        () => this.flush().catch((err) => console.error('[WebVitalsWriter] Timer flush error:', err)),
        this.FLUSH_INTERVAL_MS
      );
    }
  }

  private async flush(): Promise<void> {
    if (this.isFlushing) return;
    this.isFlushing = true;

    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    try {
      while (this.buffer.length > 0) {
        const batch = this.buffer.splice(0, this.BATCH_SIZE);
        if (batch.length === 0) break;

        try {
          await clickhouse.insert({
            table: 'web_vitals',
            values: batch,
            format: 'JSONEachRow',
          });
          this.retryCount = 0;
        } catch (err: any) {
          this.retryCount++;
          console.warn(
            `[WebVitalsWriter] ClickHouse insert failed (attempt ${this.retryCount}):`,
            err?.message || err
          );
          if (this.retryCount <= 3 && this.buffer.length < this.MAX_BUFFER) {
            this.buffer.unshift(...batch);
            this.buffer.splice(this.MAX_BUFFER);
          } else {
            // Reset retry counter after dropping poisoned batch so recovery stays active
            this.retryCount = 0;
          }
          break;
        }
      }
    } finally {
      this.isFlushing = false;
      if (this.buffer.length > 0 && !this.flushTimer) {
        const delay = this.retryCount > 0 ? Math.min(10000, this.FLUSH_INTERVAL_MS * this.retryCount) : this.FLUSH_INTERVAL_MS;
        this.flushTimer = setTimeout(
          () => this.flush().catch((err) => console.error('[WebVitalsWriter] Retry timer error:', err)),
          delay
        );
      }
    }
  }
}

export const webVitalsWriter = new WebVitalsWriter();
