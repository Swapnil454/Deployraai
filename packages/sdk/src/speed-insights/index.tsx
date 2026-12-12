import React, { useEffect } from 'react';
import {
  onLCP,
  onINP,
  onCLS,
  onFCP,
  onTTFB,
  type LCPMetricWithAttribution,
  type INPMetricWithAttribution,
  type CLSMetricWithAttribution,
  type FCPMetricWithAttribution,
  type TTFBMetricWithAttribution,
} from 'web-vitals/attribution';

export type VitalMetricName = 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';
export type VitalRating = 'good' | 'needs-improvement' | 'poor';

export interface SpeedInsightsSample {
  name: VitalMetricName;
  value: number;
  rating: VitalRating;
  route: string;
  navigationType: string;
  attribution: string;
  deviceHint: 'desktop' | 'mobile' | 'tablet';
  connection: string;
  ts: number;
}

export interface SpeedInsightsOptions {
  projectId?: string;
  deployId?: string;
  environment?: 'production' | 'preview' | 'development';
  endpoint?: string;
  sampleRate?: number;
  route?: string;
  debug?: boolean;
  beforeSend?: (sample: SpeedInsightsSample) => SpeedInsightsSample | null;
}

const DEFAULT_VITALS_ENDPOINT = 'https://deployraai-56i8.onrender.com/v1/vitals';

const registeredKeys = new Set<string>();
let currentRouteOverride: string | undefined;

function readEnv(key: string): string | undefined {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env[key];
    }
  } catch {}
  return undefined;
}

function getDefaultProjectId(): string {
  return (
    readEnv('NEXT_PUBLIC_TRACEPILOT_PROJECT_ID') ||
    readEnv('NEXT_PUBLIC_DEPLOYAI_PROJECT_ID') ||
    ''
  );
}

function getDefaultDeployId(): string {
  return (
    readEnv('NEXT_PUBLIC_TRACEPILOT_DEPLOY_ID') ||
    readEnv('NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA') ||
    ''
  );
}

function getDefaultEnvironment(): 'production' | 'preview' | 'development' {
  const env =
    readEnv('NEXT_PUBLIC_VERCEL_ENV') ||
    readEnv('NODE_ENV') ||
    'production';
  if (env === 'preview') return 'preview';
  if (env === 'development') return 'development';
  return 'production';
}

function getDeviceHint(): 'desktop' | 'mobile' | 'tablet' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth || 1280;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (w > 767 && w <= 1024 && navigator.maxTouchPoints > 1)) {
    return 'tablet';
  }
  if (w <= 767 || /Mobi|Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return 'mobile';
  }
  return 'desktop';
}

function getConnectionType(): string {
  try {
    const conn = (navigator as any)?.connection || (navigator as any)?.mozConnection || (navigator as any)?.webkitConnection;
    if (conn && typeof conn.effectiveType === 'string') {
      return conn.effectiveType;
    }
  } catch {}
  return 'unknown';
}

function extractAttribution(
  metric:
    | LCPMetricWithAttribution
    | INPMetricWithAttribution
    | CLSMetricWithAttribution
    | FCPMetricWithAttribution
    | TTFBMetricWithAttribution
): string {
  const attr: any = (metric as any).attribution;
  if (!attr || typeof attr !== 'object') return '';
  if (metric.name === 'LCP') {
    return String(attr.element || attr.url || '').slice(0, 180);
  }
  if (metric.name === 'INP') {
    return String(attr.interactionTarget || attr.interactionType || '').slice(0, 180);
  }
  if (metric.name === 'CLS') {
    return String(attr.largestShiftTarget || '').slice(0, 180);
  }
  if (metric.name === 'FCP') {
    return String(attr.loadState || '').slice(0, 180);
  }
  if (metric.name === 'TTFB') {
    return String(attr.requestTime ? `waiting:${Math.round(attr.waitingDuration || 0)}ms` : '').slice(0, 180);
  }
  return '';
}

function resolveRoute(explicitRoute?: string): string {
  if (explicitRoute && typeof explicitRoute === 'string') {
    return explicitRoute.split('?')[0].split('#')[0].slice(0, 256) || '/';
  }
  if (typeof window === 'undefined') return '/';
  return (window.location.pathname || '/').slice(0, 256);
}

/**
 * Lightweight zero-OTLP Speed Insights collector (<5 KB gzipped) using
 * web-vitals/attribution and navigator.sendBeacon / keepalive fetch.
 */
export function injectSpeedInsights(options: SpeedInsightsOptions = {}): () => void {
  if (typeof window === 'undefined') return () => {};

  const projectId = (options.projectId || getDefaultProjectId()).trim();
  if (!projectId) {
    if (options.debug) {
      console.warn('[TracePilot SpeedInsights] Missing projectId; skipping telemetry.');
    }
    return () => {};
  }

  const sampleRate =
    typeof options.sampleRate === 'number'
      ? Math.max(0, Math.min(1, options.sampleRate))
      : 1;
  if (Math.random() > sampleRate) {
    return () => {};
  }

  currentRouteOverride = options.route;

  const sessionKey = `${projectId}:${options.endpoint || DEFAULT_VITALS_ENDPOINT}`;
  if (registeredKeys.has(sessionKey)) {
    return () => {};
  }
  registeredKeys.add(sessionKey);
  let disposed = false;

  const endpointBase = options.endpoint || DEFAULT_VITALS_ENDPOINT;
  const targetUrl = endpointBase.includes('?')
    ? `${endpointBase}&projectId=${encodeURIComponent(projectId)}`
    : `${endpointBase}?projectId=${encodeURIComponent(projectId)}`;

  const deployId = (options.deployId || getDefaultDeployId()).trim();
  const environment = options.environment || getDefaultEnvironment();
  const sessionId =
    typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID()
      : `si_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  let queue: SpeedInsightsSample[] = [];
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let activeRoute = resolveRoute(currentRouteOverride);

  // Track SPA pushState/popstate route changes automatically
  const updateRouteFromLocation = () => {
    activeRoute = resolveRoute(currentRouteOverride);
  };

  const origPushState = window.history.pushState;
  const origReplaceState = window.history.replaceState;

  window.history.pushState = function (...args) {
    const res = origPushState.apply(this, args);
    updateRouteFromLocation();
    return res;
  };
  window.history.replaceState = function (...args) {
    const res = origReplaceState.apply(this, args);
    updateRouteFromLocation();
    return res;
  };
  window.addEventListener('popstate', updateRouteFromLocation);

  const flush = () => {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (queue.length === 0) return;

    const batch = queue.splice(0, 25);
    const body = JSON.stringify({
      projectId,
      deployId,
      environment,
      sessionId,
      sdkVersion: '0.2.17',
      samples: batch,
    });

    if (options.debug) {
      console.log('[TracePilot SpeedInsights] Flushing vitals batch:', batch);
    }

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        // Send as text/plain blob to avoid CORS OPTIONS preflight roundtrips
        const blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
        const queued = navigator.sendBeacon(targetUrl, blob);
        if (queued) return;
      }
    } catch {}

    try {
      fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=UTF-8',
        },
        body,
        keepalive: true,
      }).catch(() => {});
    } catch {}
  };

  const enqueueMetric = (
    metric:
      | LCPMetricWithAttribution
      | INPMetricWithAttribution
      | CLSMetricWithAttribution
      | FCPMetricWithAttribution
      | TTFBMetricWithAttribution
  ) => {
    if (disposed) return;
    const rawSample: SpeedInsightsSample = {
      name: metric.name as VitalMetricName,
      value: Number(metric.value),
      rating: (metric.rating || 'good') as VitalRating,
      route: resolveRoute(currentRouteOverride) || activeRoute,
      navigationType: String(metric.navigationType || 'navigate'),
      attribution: extractAttribution(metric),
      deviceHint: getDeviceHint(),
      connection: getConnectionType(),
      ts: Date.now(),
    };

    const processed = options.beforeSend ? options.beforeSend(rawSample) : rawSample;
    if (!processed) return;

    queue.push(processed);

    // Flush promptly when batch reaches 5 or after short settle delay
    if (queue.length >= 5) {
      flush();
    } else if (!flushTimer) {
      flushTimer = setTimeout(flush, 1500);
    }
  };

  onLCP(enqueueMetric);
  onINP(enqueueMetric);
  onCLS(enqueueMetric);
  onFCP(enqueueMetric);
  onTTFB(enqueueMetric);

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      flush();
    }
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', flush);

  return () => {
    disposed = true;
    flush();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', flush);
    window.removeEventListener('popstate', updateRouteFromLocation);
    window.history.pushState = origPushState;
    window.history.replaceState = origReplaceState;
    registeredKeys.delete(sessionKey);
  };
}

/**
 * Drop-in React/Next.js <SpeedInsights /> component (zero OTLP/rrweb bloat).
 */
export function SpeedInsights(props: SpeedInsightsOptions): null {
  useEffect(() => {
    currentRouteOverride = props.route;
  }, [props.route]);

  useEffect(() => {
    const cleanup = injectSpeedInsights(props);
    return cleanup;
  }, [props.projectId, props.deployId, props.environment, props.endpoint, props.sampleRate]);

  return null;
}

export default SpeedInsights;
