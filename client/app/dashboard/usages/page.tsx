"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Activity, Bot, ChevronDown } from "lucide-react";
import {
  AreaChart, Area,
  BarChart, Bar,
  ComposedChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from "recharts";

const RANGES = [
  { label: "24 hr", value: "24h" },
  { label: "3 day", value: "3d" },
  { label: "7 day", value: "7d" },
  { label: "15 day", value: "15d" },
  { label: "30 day", value: "30d" },
  { label: "60 day", value: "60d" },
  { label: "max",   value: "max" },
];

// ─── Chart Type 2: Segmented Square Blocks (Auto PR Fixes) ───────────────────
function SquareBlockBar(props: any) {
  const { x = 0, y = 0, width = 0, height = 0, fill } = props;
  if (height <= 0) return null;
  const blockH = 9;
  const gap = 2.5;
  const count = Math.max(1, Math.floor(height / (blockH + gap)));
  const totalH = count * (blockH + gap) - gap;
  const startY = y + height - totalH;
  return (
    <g>
      {Array.from({ length: count }, (_, i) => (
        <rect
          key={i}
          x={x + 1}
          y={startY + i * (blockH + gap)}
          width={width - 2}
          height={blockH}
          rx={1}
          ry={1}
          fill={fill}
          opacity={0.55 + (i / count) * 0.45}
        />
      ))}
    </g>
  );
}

// ─── Chart Type 4: Stepped staircase dot chart (Analytics Insights) ──────────
function StepDot(props: any) {
  const { cx, cy, fill } = props;
  if (!cx || !cy) return null;
  return (
    <circle
      cx={cx}
      cy={cy}
      r={4}
      fill={fill}
      stroke="#151519"
      strokeWidth={1.5}
    />
  );
}

// ─── Shared tooltip ───────────────────────────────────────────────────────────
function SharedTooltip({ active, payload, label, color, range }: any) {
  if (!active || !payload?.length) return null;
  const d = new Date(label);
  const dateStr = range === "24h"
    ? d.toLocaleString()
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return (
    <div className="bg-[#1c1c22] border border-zinc-700 p-3 rounded-lg shadow-xl min-w-[140px]">
      <p className="text-zinc-300 text-xs mb-2 font-medium">{dateStr}</p>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: color }} />
          <span className="text-xs text-zinc-300 font-medium">Requests</span>
        </div>
        <span className="text-sm font-bold text-white">{payload[0].value}</span>
      </div>
    </div>
  );
}

// ─── MetricChart – renders one of 4 unique chart shapes based on `chartStyle` ─
function MetricChart({
  title, feature, projectId, color, chartStyle,
}: {
  title: string;
  feature: string;
  projectId: string | null;
  color: string;
  chartStyle: "area" | "blocks" | "bars-line" | "step";
}) {
  const [range, setRange] = useState("7d");
  const [data, setData] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const projQuery = projectId ? `projectId=${projectId}&` : "";
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/projects/usage/ai?${projQuery}feature=${feature}&range=${range}`,
        { credentials: "include" }
      );
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setData(json.chartData || []);
          setTotal(json.total || 0);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [projectId, feature, range]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const formatXAxis = (dateStr: string) => {
    const d = new Date(dateStr);
    if (range === "24h") return d.toLocaleTimeString("en-US", { hour: "numeric", hour12: true });
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  return (
    <div
      className="w-full border border-zinc-700/80 bg-[#18181b] rounded-xl flex flex-col shadow-[0_12px_28px_-14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors duration-200 hover:border-zinc-600 relative"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-zinc-700/75 bg-[#202026] rounded-t-xl flex items-center justify-between relative z-20">
        <div>
          <h3 className="text-zinc-300 font-semibold text-xs uppercase tracking-wider mb-1">{title}</h3>
          <p className="text-3xl font-bold text-white tracking-tight tabular-nums">
            {loading ? <Loader2 className="h-6 w-6 animate-spin text-zinc-500" /> : total}
          </p>
        </div>

        {/* Range picker */}
        <div className="relative">
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-2 bg-[#272730] border border-zinc-600/80 text-white text-xs font-medium rounded-lg px-3.5 py-2 hover:border-zinc-500 hover:bg-[#31313c] transition-colors"
          >
            {RANGES.find((r) => r.value === range)?.label}
            <ChevronDown className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${dropdownOpen ? "rotate-180 text-white" : ""}`} />
          </button>
          {dropdownOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setDropdownOpen(false)} />
              <div className="absolute right-0 mt-2 w-32 bg-[#1c1c22] border border-zinc-700 rounded-xl shadow-2xl z-50 p-1.5 flex flex-col">
                {RANGES.map((r) => (
                  <button
                    key={r.value}
                    onClick={() => { setRange(r.value); setDropdownOpen(false); }}
                    className={`text-left px-3 py-1.5 rounded-lg text-xs transition-colors ${range === r.value ? "text-white bg-[#2c2c36] font-semibold" : "text-zinc-300 hover:bg-[#25252e] hover:text-white"}`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Chart body */}
      <div className="h-[230px] w-full bg-[#151519] rounded-b-xl px-2 pb-2 pt-1 relative z-10">
        {loading && data.length === 0 ? (
          <div className="w-full h-full flex items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-600" />
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">

            {/* ── Style 1: Smooth gradient area ─────────────────────────── */}
            {chartStyle === "area" ? (
              <AreaChart data={data} margin={{ top: 20, right: 12, left: -18, bottom: 2 }}>
                <defs>
                  <linearGradient id={`grad-${feature}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%"   stopColor={color} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#26262f" />
                <XAxis dataKey="date" tickFormatter={formatXAxis} stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} dy={8} minTickGap={28} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip content={<SharedTooltip color={color} range={range} />} cursor={{ stroke: color, strokeWidth: 1, strokeOpacity: 0.3, strokeDasharray: "4 3" }} />
                <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2.2} fillOpacity={1} fill={`url(#grad-${feature})`} animationDuration={900} activeDot={{ r: 4.5, strokeWidth: 1.5, stroke: "#151519", fill: color }} />
              </AreaChart>

            /* ── Style 2: Segmented square blocks ───────────────────────── */
            ) : chartStyle === "blocks" ? (
              <BarChart data={data} margin={{ top: 16, right: 12, left: -18, bottom: 2 }} barCategoryGap="18%">
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#26262f" />
                <XAxis dataKey="date" tickFormatter={formatXAxis} stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} dy={8} minTickGap={28} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip content={<SharedTooltip color={color} range={range} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                <Bar dataKey="value" shape={<SquareBlockBar fill={color} />} radius={[2, 2, 0, 0]}>
                  {data.map((_, i) => (
                    <Cell key={i} fill={color} />
                  ))}
                </Bar>
              </BarChart>

            /* ── Style 3: Thin bars + overlay line (Composed) ───────────── */
            ) : chartStyle === "bars-line" ? (
              <ComposedChart data={data} margin={{ top: 20, right: 12, left: -18, bottom: 2 }}>
                <defs>
                  <linearGradient id={`bar-grad-${feature}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%"   stopColor={color} stopOpacity={0.55} />
                    <stop offset="100%" stopColor={color} stopOpacity={0.12} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#26262f" />
                <XAxis dataKey="date" tickFormatter={formatXAxis} stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} dy={8} minTickGap={28} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip content={<SharedTooltip color={color} range={range} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                <Bar dataKey="value" fill={`url(#bar-grad-${feature})`} radius={[3, 3, 0, 0]} barSize={10} />
                <Line type="monotone" dataKey="value" stroke={color} strokeWidth={2.2} dot={false} activeDot={{ r: 4.5, fill: color, strokeWidth: 1.5, stroke: "#151519" }} />
              </ComposedChart>

            /* ── Style 4: Stepped staircase with crisp dots ────────────── */
            ) : (
              <AreaChart data={data} margin={{ top: 20, right: 12, left: -18, bottom: 2 }}>
                <defs>
                  <linearGradient id={`step-grad-${feature}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%"   stopColor={color} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#26262f" />
                <XAxis dataKey="date" tickFormatter={formatXAxis} stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} dy={8} minTickGap={28} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip content={<SharedTooltip color={color} range={range} />} cursor={{ stroke: color, strokeWidth: 1, strokeOpacity: 0.25, strokeDasharray: "4 3" }} />
                <Area
                  type="stepAfter"
                  dataKey="value"
                  stroke={color}
                  strokeWidth={2}
                  fillOpacity={1}
                  fill={`url(#step-grad-${feature})`}
                  animationDuration={900}
                  dot={<StepDot fill={color} />}
                  activeDot={{ r: 5, fill: color, strokeWidth: 1.5, stroke: "#151519" }}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

// ─── Page shell ───────────────────────────────────────────────────────────────
export default function UsagesPage() {
  return (
    <Suspense fallback={<div className="flex justify-center items-center py-20"><Loader2 className="h-8 w-8 animate-spin text-zinc-500" /></div>}>
      <UsagesContent />
    </Suspense>
  );
}

function UsagesContent() {
  const searchParams = useSearchParams();
  const projectId = searchParams?.get("projectId");

  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(true);

  const fetchRecentActivity = useCallback(async () => {
    setLoadingActivity(true);
    try {
      const projQuery = projectId ? `projectId=${projectId}&` : "";
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/projects/usage/ai?${projQuery}feature=total&range=14d`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.success) setRecentActivity(data.recentActivity || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingActivity(false);
    }
  }, [projectId]);

  useEffect(() => { fetchRecentActivity(); }, [fetchRecentActivity]);

  const formatDateTime = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  const getFeatureLabel = (feature: string) => {
    switch (feature) {
      case "auto_pr_fix":        return "Auto PR Fix";
      case "deployment_analysis": return "Deployment Analysis";
      case "analytics_insight":  return "Analytics Insight";
      default:                   return feature;
    }
  };

  const featureColors: Record<string, string> = {
    auto_pr_fix:        "#22c55e",
    deployment_analysis:"#f97316",
    analytics_insight:  "#a855f7",
  };

  return (
    <div className="w-full flex flex-col min-h-full bg-black">
      <div className="p-8 w-full flex-1">
        <div className="max-w-[1440px] w-full mx-auto">

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8">
            <div>
              <h1 className="text-2xl font-bold text-white mb-1 tracking-tight">AI Observability</h1>
              <p className="text-zinc-400 text-sm">Monitor your automated AI workflows and track model usage over time.</p>
            </div>
          </div>

          {/* ── 4 charts, each with a different shape ── */}
          <div className="w-full mb-10 grid grid-cols-1 lg:grid-cols-2 gap-6 relative">

            {/* 1 – Smooth area (hero metric) */}
            <MetricChart
              title="Total AI Requests"
              feature="total"
              projectId={projectId}
              color="#ffffff"
              chartStyle="area"
            />

            {/* 2 – Segmented square blocks */}
            <MetricChart
              title="Auto PR Fixes"
              feature="auto_pr_fix"
              projectId={projectId}
              color="#22c55e"
              chartStyle="blocks"
            />

            {/* 3 – Thin bars + line overlay */}
            <MetricChart
              title="Deployment Analysis"
              feature="deployment_analysis"
              projectId={projectId}
              color="#f97316"
              chartStyle="bars-line"
            />

            {/* 4 – Stepped staircase + glowing dots */}
            <MetricChart
              title="Analytics Insights"
              feature="analytics_insight"
              projectId={projectId}
              color="#a855f7"
              chartStyle="step"
            />
          </div>

          {/* ── Recent Activity table ── */}
          <div className="w-full border border-zinc-700/80 bg-[#18181b] rounded-xl overflow-hidden mb-12 shadow-[0_12px_28px_-14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="px-6 py-4 border-b border-zinc-700/75 bg-[#202026]">
              <div className="flex items-center gap-2.5">
                <Activity className="h-5 w-5 text-zinc-300" />
                <h3 className="text-base font-semibold text-white tracking-tight">Recent AI Activity</h3>
              </div>
            </div>

            {loadingActivity ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
              </div>
            ) : recentActivity.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-[#1a1a20]">
                      <th className="py-3 px-6 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Timestamp</th>
                      <th className="py-3 px-6 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Project</th>
                      <th className="py-3 px-6 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Action</th>
                      <th className="py-3 px-6 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {recentActivity.map((activity: any) => {
                      const fc = featureColors[activity.feature] || "#6366f1";
                      return (
                        <tr key={activity._id} className="hover:bg-[#1f1f25] transition-colors">
                          <td className="py-3.5 px-6 text-sm text-zinc-300 whitespace-nowrap">
                            {formatDateTime(activity.createdAt)}
                          </td>
                          <td className="py-3.5 px-6">
                            {activity.projectId ? (
                              <div className="flex flex-col">
                                <span className="text-sm font-medium text-white">{activity.projectId.repoName}</span>
                                <span className="text-xs text-zinc-400">{activity.projectId.repoFullName}</span>
                              </div>
                            ) : (
                              <span className="text-sm text-zinc-500 italic">Unknown Project</span>
                            )}
                          </td>
                          <td className="py-3.5 px-6">
                            <div
                              className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border"
                              style={{ background: `${fc}14`, color: fc, borderColor: `${fc}35` }}
                            >
                              {getFeatureLabel(activity.feature)}
                            </div>
                          </td>
                          <td className="py-3.5 px-6">
                            <div className="flex items-center gap-2">
                              <div className="w-2 h-2 rounded-full bg-emerald-500" />
                              <span className="text-sm text-zinc-200">Completed</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-12 flex flex-col items-center justify-center text-center">
                <Bot className="h-10 w-10 text-zinc-600 mb-3" />
                <p className="text-zinc-300 font-medium">No recent AI activity found</p>
                <p className="text-xs text-zinc-500 mt-1">Activities will appear here once you use AI features.</p>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
