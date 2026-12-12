import React from 'react';
import { BaseEdge, Edge, EdgeLabelRenderer, EdgeProps, getBezierPath } from '@xyflow/react';

interface AnimatedEdgeData extends Record<string, unknown> {
  requestCount?: number;
  errorCount?: number;
  errorRate?: number;
  avgLatency?: number;
  p95Latency?: number;
  edgeKind?: 'runtime' | 'config' | 'monitor';
  badgeText?: string;
}

type AnimatedEdgeType = Edge<AnimatedEdgeData>;

export function AnimatedEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
  selected,
}: EdgeProps<AnimatedEdgeType>) {
  // Smooth cubic bezier curves instead of rigid 90-degree step corners
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.34,
  });

  const edgeKind = data?.edgeKind || 'runtime';
  const isConfig = edgeKind === 'config';
  const isMonitor = edgeKind === 'monitor';
  const isHighError = (data?.errorRate ?? 0) > 0.05;

  const baseColor = isHighError
    ? '#f87171'
    : selected
    ? '#ffffff'
    : isMonitor
    ? '#34d399'
    : isConfig
    ? '#f59e0b'
    : '#818cf8';

  const pulseColor = isHighError ? '#fecaca' : '#f4f4f5';

  const reqs = Number(data?.requestCount || 0);
  const avgMs = Math.round(Number(data?.avgLatency || 0));
  const labelText =
    reqs > 0
      ? `${reqs.toLocaleString()} ${isMonitor ? 'probes' : 'req'} · ${avgMs.toLocaleString()} ms`
      : data?.badgeText || (isConfig ? 'Configured' : 'Monitor');

  return (
    <>
      <BaseEdge
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          ...style,
          strokeWidth: selected ? 2.6 : 1.9,
          stroke: baseColor,
          opacity: selected ? 0.95 : isConfig ? 0.45 : 0.65,
          strokeDasharray: isConfig ? '5, 5' : undefined,
        }}
      />
      {!isConfig && (
        <BaseEdge
          path={edgePath}
          style={{
            ...style,
            strokeWidth: selected ? 2.4 : 1.7,
            stroke: pulseColor,
            opacity: selected ? 0.95 : 0.75,
            strokeDasharray: '4, 8',
            animation: 'dashdraw 1.15s linear infinite',
          }}
        />
      )}
      {labelText && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            }}
            className={`nodrag nopan pointer-events-auto cursor-pointer px-2.5 py-1 rounded-full text-[11px] font-medium tabular-nums border shadow-lg transition-colors max-w-[195px] truncate ${
              isHighError
                ? 'bg-red-950/95 border-red-400/70 text-red-100'
                : isConfig
                ? 'bg-[#1c1c22]/95 border-amber-500/40 text-amber-200 hover:border-amber-400'
                : isMonitor
                ? 'bg-[#1c1c22]/95 border-emerald-500/40 text-emerald-200 hover:border-emerald-400'
                : selected
                ? 'bg-zinc-100 border-white text-zinc-950 font-semibold'
                : 'bg-[#1b1b22]/95 border-indigo-400/45 text-zinc-100 hover:border-zinc-300'
            }`}
          >
            {labelText}
          </div>
        </EdgeLabelRenderer>
      )}
      <style>{`
        @keyframes dashdraw {
          from {
            stroke-dashoffset: 12;
          }
          to {
            stroke-dashoffset: 0;
          }
        }
      `}</style>
    </>
  );
}
