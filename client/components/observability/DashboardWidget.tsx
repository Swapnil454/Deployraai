"use client";

import React, { useEffect, useState } from "react";
import { Loader2, GripHorizontal, Trash2, Activity, BarChart3, Hash } from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

export interface WidgetDef {
  id: string;
  title: string;
  chartType: 'line' | 'bar' | 'number';
  eventName: string;
  aggregation: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX';
  property?: string;
  window: '1h' | '24h' | '7d';
}

function formatCompact(val: number) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 1,
    notation: val > 9999 ? 'compact' : 'standard',
  }).format(val);
}

export function DashboardWidget({
  projectId,
  widget,
  onDelete,
}: {
  projectId: string;
  widget: WidgetDef;
  onDelete?: () => void;
}) {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;
    async function fetchData() {
      try {
        setLoading(true);
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/custom-dashboards/query`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            projectId,
            eventName: widget.eventName,
            aggregation: widget.aggregation,
            property: widget.property,
            window: widget.window
          })
        });
        
        if (!res.ok) throw new Error("Failed to load data");
        const json = await res.json();
        if (isMounted) {
          setData(json.data || []);
          setError("");
        }
      } catch (err: any) {
        if (isMounted) setError(err.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    fetchData();
    return () => { isMounted = false; };
  }, [projectId, widget]);

  if (loading) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#18181b] rounded-2xl border border-zinc-700/80">
        <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full h-full p-6 flex flex-col items-center justify-center bg-[#18181b] rounded-2xl border border-red-500/40">
        <div className="h-10 w-10 rounded-full bg-red-500/10 border border-red-500/25 flex items-center justify-center mb-3">
          <span className="text-red-400 font-bold text-lg">!</span>
        </div>
        <h3 className="text-[14px] font-semibold text-white mb-1">Widget Error</h3>
        <p className="text-xs text-zinc-400 text-center max-w-[200px] break-words">{error}</p>
      </div>
    );
  }

  // Handle Empty State
  if (data.length === 0) {
    return (
      <div className="w-full h-full flex flex-col bg-[#18181b] rounded-2xl border border-zinc-700/80 overflow-hidden">
        <div className="px-4 py-3 bg-[#202026] border-b border-zinc-700/75 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white truncate">{widget.title}</h3>
          <span className="shrink-0 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#18181b] border border-zinc-700 text-zinc-300">
            {widget.window} · {widget.aggregation}
          </span>
        </div>
        <div className="flex-1 p-5 flex flex-col items-center justify-center bg-[#151519] overflow-y-auto">
          <h4 className="text-sm font-semibold text-zinc-100 mb-1.5 text-center tracking-tight">
            No data for &ldquo;{widget.eventName}&rdquo;
          </h4>
          <p className="text-xs text-zinc-400 mb-3 text-center max-w-[280px]">
            Emit custom telemetry from your app to populate this chart:
          </p>
          <pre className="bg-[#1c1c22] border border-zinc-700/80 rounded-lg p-3 text-[11px] text-zinc-200 overflow-x-auto w-full font-mono">
            <code>
              {`tracepilot.track('${widget.eventName}'${widget.property ? `, {\n  ${widget.property}: 123\n}` : `, {}`})`}
            </code>
          </pre>
          <p className="text-[10px] font-medium text-zinc-500 mt-3 text-center tracking-wide uppercase">
            Events appear within 30 seconds
          </p>
        </div>
      </div>
    );
  }

  // Format timestamp for X-Axis based on window
  const formatTime = (ts: number) => {
    const d = new Date(ts);
    if (widget.window === '1h') return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (widget.window === '7d') return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const values = data.map((d) => Number(d.value || 0));
  const total = values.reduce((acc, v) => acc + v, 0);
  const avg = values.length > 0 ? total / values.length : 0;
  const peak = values.length > 0 ? Math.max(...values) : 0;
  const latest = values.length > 0 ? values[values.length - 1] : 0;
  const summaryVal = widget.aggregation === 'AVG' ? avg : total;
  const summaryFormatted = formatCompact(summaryVal);

  const ChartIcon =
    widget.chartType === 'bar' ? BarChart3 : widget.chartType === 'number' ? Hash : Activity;

  const ChartContainer = ({ children }: { children: React.ReactNode }) => (
    <div className="w-full h-full bg-[#18181d] border border-zinc-700/85 hover:border-zinc-500/90 transition-colors rounded-2xl overflow-hidden flex flex-col shadow-[0_12px_30px_rgba(0,0,0,0.45)]">
      {/* Header with non-intrusive drag handle & delete button */}
      <div className="px-4 py-3 bg-[#21212a] border-b border-zinc-700/80 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2.5 flex-1">
          <button
            type="button"
            className="drag-handle widget-drag-handle shrink-0 p-1.5 rounded-lg bg-[#2a2a35] border border-zinc-600/70 text-zinc-300 hover:text-white cursor-grab active:cursor-grabbing transition-colors"
            title="Drag to move widget"
            aria-label="Drag to move widget"
          >
            <GripHorizontal className="w-3.5 h-3.5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-white truncate tracking-tight">
                {widget.title}
              </h3>
              <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#18181d] border border-zinc-700 text-zinc-300">
                <ChartIcon className="w-3 h-3 text-indigo-400" />
                {widget.window} · {widget.aggregation}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 truncate">
              Event: <span className="text-zinc-300 font-medium">{widget.eventName}</span>
            </p>
          </div>
        </div>

        {onDelete && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="shrink-0 p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
            title="Delete widget"
            aria-label="Delete widget"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* KPI Strip + Inset Graph Box */}
      <div className="flex-1 min-h-0 flex flex-col gap-3 p-4 bg-[#18181d]">
        {widget.chartType !== 'number' && (
          <div className="grid grid-cols-3 gap-2 shrink-0">
            <div className="px-3 py-2 rounded-xl bg-[#202027] border border-zinc-700/70">
              <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-medium">
                {widget.aggregation === 'AVG' ? 'Average' : 'Total'}
              </p>
              <p className="text-sm font-semibold text-white tabular-nums mt-0.5">
                {summaryFormatted}
              </p>
            </div>
            <div className="px-3 py-2 rounded-xl bg-[#202027] border border-zinc-700/70">
              <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-medium">Peak</p>
              <p className="text-sm font-semibold text-zinc-100 tabular-nums mt-0.5">
                {formatCompact(peak)}
              </p>
            </div>
            <div className="px-3 py-2 rounded-xl bg-[#202027] border border-zinc-700/70">
              <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-medium">Latest</p>
              <p className="text-sm font-semibold text-zinc-100 tabular-nums mt-0.5">
                {formatCompact(latest)}
              </p>
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 w-full rounded-xl border border-zinc-800/90 bg-[#121216] p-3">
          {children}
        </div>
      </div>
    </div>
  );

  if (widget.chartType === 'number') {
    return (
      <ChartContainer>
        <div className="flex flex-col items-center justify-center h-full gap-1.5">
          <span className="text-4xl font-bold text-indigo-400 tabular-nums">{summaryFormatted}</span>
          <span className="text-xs text-zinc-400">{widget.eventName}</span>
        </div>
      </ChartContainer>
    );
  }

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-[#1e1e26] border border-zinc-600/80 rounded-lg px-3 py-2 text-xs shadow-xl">
          <p className="text-zinc-400 mb-1">{formatTime(label)}</p>
          <p className="text-white font-semibold tabular-nums">
            {Number(payload[0].value || 0).toLocaleString()}
          </p>
        </div>
      );
    }
    return null;
  };

  const gradientId = `widget-area-${widget.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <ChartContainer>
      <ResponsiveContainer width="100%" height="100%">
        {widget.chartType === 'bar' ? (
          <BarChart data={data} margin={{ top: 10, right: 10, left: -12, bottom: 2 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#24242d" vertical={false} />
            <XAxis
              dataKey="timestamp"
              tickFormatter={formatTime}
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#71717a', fontSize: 11 }}
              tickMargin={8}
              minTickGap={24}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#71717a', fontSize: 11 }}
              tickFormatter={(v) => formatCompact(Number(v))}
            />
            <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<CustomTooltip />} />
            <Bar dataKey="value" fill="#818cf8" radius={[5, 5, 0, 0]} maxBarSize={36} />
          </BarChart>
        ) : (
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -12, bottom: 2 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#818cf8" stopOpacity={0.32} />
                <stop offset="100%" stopColor="#818cf8" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#24242d" vertical={false} />
            <XAxis
              dataKey="timestamp"
              tickFormatter={formatTime}
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#71717a', fontSize: 11 }}
              tickMargin={8}
              minTickGap={24}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#71717a', fontSize: 11 }}
              tickFormatter={(v) => formatCompact(Number(v))}
            />
            <Tooltip
              cursor={{ stroke: '#52525b', strokeWidth: 1, strokeDasharray: '4 4' }}
              content={<CustomTooltip />}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#818cf8"
              strokeWidth={2.2}
              fill={`url(#${gradientId})`}
              dot={{ r: 2.5, fill: '#a5b4fc', strokeWidth: 0 }}
              activeDot={{ r: 4.5, fill: '#ffffff', stroke: '#818cf8', strokeWidth: 2 }}
            />
          </AreaChart>
        )}
      </ResponsiveContainer>
    </ChartContainer>
  );
}
