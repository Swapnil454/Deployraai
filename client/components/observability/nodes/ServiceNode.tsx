import React from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  Database,
  Server,
  Globe,
  Box,
  Mail,
  Sparkles,
  CreditCard,
  Shield,
  HardDrive,
  Layers,
  Zap,
  MessageSquare,
  Plug,
  Radio,
  Bot,
} from 'lucide-react';

export interface TopologyOperationMetric {
  operation: string;
  requestCount: number;
  avgLatency: number;
  p95Latency: number;
  errorCount: number;
}

export type TopologyServiceType =
  | 'frontend'
  | 'service'
  | 'database'
  | 'email'
  | 'ai'
  | 'payments'
  | 'auth'
  | 'storage'
  | 'cache'
  | 'queue'
  | 'messaging'
  | 'external_api'
  | 'monitor'
  | 'external_caller';

export interface TopologyNodeDetails {
  categoryLabel?: string;
  provider?: string;
  host?: string;
  port?: string;
  dbName?: string;
  protocol?: string;
  envKeys?: string[];
  packages?: string[];
  endpoints?: string[];
  platform?: string;
  liveUrls?: string[];
}

export interface ServiceNodeData {
  label: string;
  serviceType: TopologyServiceType;
  layer?: 'core' | 'integration' | 'monitor';
  status?: 'active' | 'configured' | 'degraded';
  discoverySources?: string[];
  sdkLanguage?: string;
  errorRate: number;
  errorCount?: number;
  avgLatency: number;
  p50Latency?: number;
  p95Latency?: number;
  requestCount: number;
  probeCount?: number;
  details?: TopologyNodeDetails;
  topOperations?: TopologyOperationMetric[];
}

function formatMs(ms?: number) {
  const val = Number(ms || 0);
  if (val > 0 && val < 1) return '<1 ms';
  return `${Math.round(val).toLocaleString()} ms`;
}

const TYPE_META: Record<
  TopologyServiceType,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    iconClass: string;
    badgeClass: string;
    topAccent: string;
  }
> = {
  frontend: {
    label: 'Frontend SPA',
    icon: Globe,
    iconClass: 'bg-sky-500/12 text-sky-300 border-sky-500/30',
    badgeClass: 'bg-sky-500/10 text-sky-200 border-sky-500/25',
    topAccent: 'border-t-sky-400/70',
  },
  service: {
    label: 'Backend Service',
    icon: Server,
    iconClass: 'bg-indigo-500/12 text-indigo-300 border-indigo-500/30',
    badgeClass: 'bg-indigo-500/10 text-indigo-200 border-indigo-500/25',
    topAccent: 'border-t-indigo-400/70',
  },
  database: {
    label: 'Database',
    icon: Database,
    iconClass: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
    badgeClass: 'bg-emerald-500/10 text-emerald-200 border-emerald-500/25',
    topAccent: 'border-t-emerald-400/70',
  },
  email: {
    label: 'Email Service',
    icon: Mail,
    iconClass: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
    badgeClass: 'bg-amber-500/10 text-amber-200 border-amber-500/25',
    topAccent: 'border-t-amber-400/70',
  },
  ai: {
    label: 'AI / LLM API',
    icon: Sparkles,
    iconClass: 'bg-violet-500/12 text-violet-300 border-violet-500/30',
    badgeClass: 'bg-violet-500/10 text-violet-200 border-violet-500/25',
    topAccent: 'border-t-violet-400/70',
  },
  payments: {
    label: 'Payments API',
    icon: CreditCard,
    iconClass: 'bg-teal-500/12 text-teal-300 border-teal-500/30',
    badgeClass: 'bg-teal-500/10 text-teal-200 border-teal-500/25',
    topAccent: 'border-t-teal-400/70',
  },
  auth: {
    label: 'Auth / Identity',
    icon: Shield,
    iconClass: 'bg-cyan-500/12 text-cyan-300 border-cyan-500/30',
    badgeClass: 'bg-cyan-500/10 text-cyan-200 border-cyan-500/25',
    topAccent: 'border-t-cyan-400/70',
  },
  storage: {
    label: 'Object Storage',
    icon: HardDrive,
    iconClass: 'bg-orange-500/12 text-orange-300 border-orange-500/30',
    badgeClass: 'bg-orange-500/10 text-orange-200 border-orange-500/25',
    topAccent: 'border-t-orange-400/70',
  },
  cache: {
    label: 'Cache Store',
    icon: Layers,
    iconClass: 'bg-rose-500/12 text-rose-300 border-rose-500/30',
    badgeClass: 'bg-rose-500/10 text-rose-200 border-rose-500/25',
    topAccent: 'border-t-rose-400/70',
  },
  queue: {
    label: 'Message Queue',
    icon: Zap,
    iconClass: 'bg-yellow-500/12 text-yellow-300 border-yellow-500/30',
    badgeClass: 'bg-yellow-500/10 text-yellow-200 border-yellow-500/25',
    topAccent: 'border-t-yellow-400/70',
  },
  messaging: {
    label: 'Messaging / Webhook',
    icon: MessageSquare,
    iconClass: 'bg-pink-500/12 text-pink-300 border-pink-500/30',
    badgeClass: 'bg-pink-500/10 text-pink-200 border-pink-500/25',
    topAccent: 'border-t-pink-400/70',
  },
  external_api: {
    label: 'External API',
    icon: Plug,
    iconClass: 'bg-slate-500/15 text-slate-200 border-slate-500/35',
    badgeClass: 'bg-slate-500/12 text-slate-200 border-slate-500/30',
    topAccent: 'border-t-slate-400/70',
  },
  monitor: {
    label: 'Monitor / Probe',
    icon: Radio,
    iconClass: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
    badgeClass: 'bg-emerald-500/10 text-emerald-200 border-emerald-500/25',
    topAccent: 'border-t-emerald-400/70',
  },
  external_caller: {
    label: 'External Caller',
    icon: Bot,
    iconClass: 'bg-zinc-600/25 text-zinc-200 border-zinc-500/40',
    badgeClass: 'bg-zinc-700/30 text-zinc-200 border-zinc-600/50',
    topAccent: 'border-t-zinc-400/70',
  },
};

export function ServiceNode({
  data,
  selected,
  targetPosition = Position.Left,
  sourcePosition = Position.Right,
}: any) {
  const errorRate = Number(data.errorRate || 0);
  const errorCount = Math.round(Number(data.errorCount || 0));
  const avgLatency = Number(data.avgLatency || 0);
  const p95Latency = Number(data.p95Latency || 0);
  const requestCount = Number(data.requestCount || 0);
  const probeCount = Number(data.probeCount || 0);
  const appRequests = Math.max(0, requestCount - probeCount);
  const discoverySources: string[] = Array.isArray(data.discoverySources) ? data.discoverySources : [];
  const hasRuntimeMetrics =
    requestCount > 0 && (discoverySources.length === 0 || discoverySources.includes('runtime_trace'));
  const isConfiguredStandby = data.status === 'configured' || !hasRuntimeMetrics;

  const isHighError = errorRate > 0.05 || data.status === 'degraded';
  const isHighLatency = avgLatency > 2500;
  const isUnhealthy = isHighError || isHighLatency;

  const serviceType: TopologyServiceType = data.serviceType || 'service';
  const meta = TYPE_META[serviceType] || {
    label: 'Service',
    icon: Box,
    iconClass: 'bg-[#2a2a34] text-zinc-200 border-zinc-600/75',
    badgeClass: 'bg-[#272730] text-zinc-300 border-zinc-600/70',
    topAccent: 'border-t-zinc-400/70',
  };
  const Icon =
    serviceType === 'service' && !String(data.label || '').toLowerCase().includes('api')
      ? Server
      : meta.icon;

  const details: TopologyNodeDetails = data.details || {};
  const proofSignals = [
    ...(details.envKeys || []),
    ...(details.packages || []),
  ].slice(0, 3);

  const subtitleHost = details.host
    ? `${details.host}${details.port ? `:${details.port}` : ''}`
    : details.platform
    ? details.platform.toUpperCase()
    : '';

  return (
    <div
      className={`flex flex-col w-[296px] min-h-[268px] h-auto rounded-2xl overflow-hidden bg-[#18181d] border border-t-2 transition-colors shadow-[0_16px_38px_rgba(0,0,0,0.85)] relative ${
        meta.topAccent
      } ${
        selected
          ? 'border-white ring-1 ring-white/40'
          : isUnhealthy
          ? 'border-red-500/75'
          : 'border-zinc-600/75 hover:border-zinc-400/80'
      }`}
    >
      <Handle
        type="target"
        position={targetPosition}
        className="w-2.5 h-2.5 bg-zinc-200 border-2 border-[#18181d] opacity-0"
      />

      {/* Elevated card header with refined category icon & badge */}
      <div className="flex items-start gap-3.5 px-5 py-4 bg-[#212129] border-b border-zinc-700/75">
        <div
          className={`shrink-0 p-2.5 rounded-xl border ${
            isUnhealthy ? 'bg-red-500/15 text-red-400 border-red-500/35' : meta.iconClass
          }`}
        >
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-zinc-100 text-[15px] leading-snug tracking-tight break-words">
              {data.label}
            </h3>
            <span
              className={`shrink-0 mt-1.5 w-2 h-2 rounded-full ${
                isUnhealthy
                  ? 'bg-red-400'
                  : isConfiguredStandby
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
              }`}
              title={isConfiguredStandby ? 'Detected in config/code (awaiting traffic)' : 'Live trace traffic'}
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider border ${meta.badgeClass}`}
            >
              {meta.label}
            </span>
            {data.sdkLanguage && data.sdkLanguage !== serviceType && data.sdkLanguage !== 'configured' && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#18181d] text-zinc-300 border border-zinc-700/80">
                {data.sdkLanguage}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Metrics or Static Integration Proof Body */}
      {!isConfiguredStandby ? (
        <div className="flex-1 flex flex-col justify-between gap-3 px-5 py-4.5">
          <div className="flex justify-between items-baseline border-b border-zinc-800/90 pb-2.5">
            <div>
              <span className="text-[12px] text-zinc-400 font-medium">Requests</span>
              {probeCount > 0 && (
                <p className="text-[10px] text-zinc-400/90 mt-0.5">
                  {appRequests.toLocaleString()} app · {probeCount.toLocaleString()} probes
                </p>
              )}
            </div>
            <span className="text-zinc-50 font-semibold text-[14px] tabular-nums">
              {requestCount.toLocaleString()}
            </span>
          </div>

          <div className="flex justify-between items-center border-b border-zinc-800/90 pb-2.5">
            <span className="text-[12px] text-zinc-400 font-medium">Avg Latency</span>
            <span
              className={`font-semibold text-[13px] tabular-nums ${
                isHighLatency ? 'text-red-400' : 'text-zinc-100'
              }`}
            >
              {formatMs(avgLatency)}
            </span>
          </div>

          <div className="flex justify-between items-center border-b border-zinc-800/90 pb-2.5">
            <span className="text-[12px] text-zinc-400 font-medium">P95 Latency</span>
            <span className="font-semibold text-[13px] text-zinc-100 tabular-nums">
              {formatMs(p95Latency)}
            </span>
          </div>

          <div className="flex justify-between items-center pt-0.5">
            <span className="text-[12px] text-zinc-400 font-medium">Errors</span>
            <span
              className={`font-semibold text-[13px] tabular-nums ${
                isHighError ? 'text-red-400' : errorCount > 0 ? 'text-amber-300' : 'text-emerald-400'
              }`}
            >
              {(errorRate * 100).toFixed(2)}%
              {errorCount > 0 ? ` (${errorCount})` : ''}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between gap-3 px-5 py-4.5">
          <div className="flex justify-between items-center border-b border-zinc-800/90 pb-2.5">
            <span className="text-[12px] text-zinc-400 font-medium">State</span>
            <span className="text-[12px] font-semibold text-amber-300">
              Configured · Standby
            </span>
          </div>

          <div className="flex justify-between items-center border-b border-zinc-800/90 pb-2.5">
            <span className="text-[12px] text-zinc-400 font-medium">Discovery</span>
            <span className="text-[12px] font-medium text-zinc-100">
              {discoverySources
                .map((s) =>
                  s === 'env_config'
                    ? 'Env Keys'
                    : s === 'repo_code'
                    ? 'Repo SDK'
                    : s === 'platform_monitor'
                    ? 'Monitor'
                    : 'Trace'
                )
                .join(' · ') || 'Config'}
            </span>
          </div>

          <div className="flex flex-col gap-1.5 pt-0.5">
            <span className="text-[11px] text-zinc-400 font-medium">Detected Signals</span>
            <div className="flex flex-wrap gap-1.5">
              {proofSignals.length > 0 ? (
                proofSignals.map((sig) => (
                  <span
                    key={sig}
                    className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#24242d] text-zinc-100 border border-zinc-600/80 truncate max-w-[245px]"
                  >
                    {sig}
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-zinc-400">Linked via project metadata</span>
              )}
            </div>
          </div>
        </div>
      )}

      {(subtitleHost || (hasRuntimeMetrics && proofSignals.length > 0)) && (
        <div className="px-5 py-2.5 bg-[#141418] border-t border-zinc-700/75 flex items-center justify-between gap-2 text-[10px] text-zinc-300">
          <span className="truncate" title={subtitleHost || proofSignals.join(', ')}>
            {subtitleHost || proofSignals.join(' · ')}
          </span>
          {details.protocol && (
            <span className="shrink-0 font-semibold text-zinc-100 uppercase">
              {details.protocol}
            </span>
          )}
        </div>
      )}

      <Handle
        type="source"
        position={sourcePosition}
        className="w-2.5 h-2.5 bg-zinc-200 border-2 border-[#18181d] opacity-0"
      />
    </div>
  );
}
