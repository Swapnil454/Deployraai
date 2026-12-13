"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Activity, Bot, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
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
];

const FEATURE_META: Record<string, { label: string; badgeClass: string }> = {
  pr_code_review: {
    label: "PR Code Review",
    badgeClass: "bg-[#102636] text-[#7dd3fc] border-[#1f4e6e]",
  },
  security_scan: {
    label: "Deep Security Scan",
    badgeClass: "bg-[#301219] text-[#fda4af] border-[#6e2434]",
  },
  agent_chat: {
    label: "Agent Chat",
    badgeClass: "bg-[#1a1b38] text-[#a5b4fc] border-[#383a75]",
  },
  auto_pr_fix: {
    label: "Auto Fix PR",
    badgeClass: "bg-[#0f291c] text-[#86efac] border-[#1f573b]",
  },
  deployment_analysis: {
    label: "Build Error Analysis",
    badgeClass: "bg-[#2b180e] text-[#fdba74] border-[#6e3818]",
  },
  analytics_insight: {
    label: "Analytics Insight",
    badgeClass: "bg-[#231433] text-[#d8b4fe] border-[#52277a]",
  },
  patch_validation: {
    label: "Patch Verification",
    badgeClass: "bg-[#0f2926] text-[#5eead4] border-[#1e5750]",
  },
};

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
          width={Math.max(4, width - 2)}
          height={blockH}
          rx={1}
          ry={1}
          fill={fill}
          opacity={0.6 + (i / count) * 0.4}
        />
      ))}
    </g>
  );
}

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

function SharedTooltip({ active, payload, label, color, range, valueLabel = "Requests" }: any) {
  if (!active || !payload?.length) return null;
  const d = new Date(label);
  const dateStr =
    range === "24h"
      ? d.toLocaleString()
      : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return (
    <div className="bg-[#18181f] border border-zinc-700 p-3 rounded-lg shadow-xl min-w-[150px]">
      <p className="text-zinc-300 text-xs mb-2 font-medium">{dateStr}</p>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: color }} />
          <span className="text-xs text-zinc-200 font-medium">{valueLabel}</span>
        </div>
        <span className="text-sm font-bold text-white">
          {Number(payload[0].value || 0).toLocaleString()}
        </span>
      </div>
    </div>
  );
}

function MetricChart({
  title,
  feature,
  metric = "requests",
  projectId,
  color,
  chartStyle,
}: {
  title: string;
  feature: string;
  metric?: "requests" | "tokens";
  projectId: string | null;
  color: string;
  chartStyle: "area" | "blocks" | "bars-line" | "step";
}) {
  const [range, setRange] = useState("7d");
  const [data, setData] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const gradId = `${feature}-${metric}`;

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const projQuery = projectId ? `projectId=${projectId}&` : "";
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/projects/usage/ai?${projQuery}feature=${feature}&metric=${metric}&range=${range}`,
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
  }, [projectId, feature, metric, range]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const formatXAxis = (dateStr: string) => {
    const d = new Date(dateStr);
    if (range === "24h") return d.toLocaleTimeString("en-US", { hour: "numeric", hour12: true });
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  return (
    <div className="w-full border border-zinc-800 bg-[#141418] rounded-xl flex flex-col transition-colors duration-200 hover:border-zinc-700 relative">
      {/* Header */}
      <div className="px-6 py-4 border-b border-zinc-800 bg-[#191920] rounded-t-xl flex items-center justify-between relative z-20">
        <div>
          <h3 className="text-zinc-200 font-semibold text-[12.5px] uppercase tracking-wider mb-1">{title}</h3>
          <p className="text-3xl font-bold text-white tracking-tight tabular-nums">
            {loading ? <Loader2 className="h-6 w-6 animate-spin text-zinc-500" /> : total.toLocaleString()}
          </p>
        </div>

        {/* Range picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-2 bg-[#22222b] border border-zinc-700 text-white text-xs font-medium rounded-lg px-3.5 py-2 hover:border-zinc-500 hover:bg-[#2a2a35] transition-colors"
          >
            {RANGES.find((r) => r.value === range)?.label}
            <ChevronDown
              className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${
                dropdownOpen ? "rotate-180 text-white" : ""
              }`}
            />
          </button>
          {dropdownOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setDropdownOpen(false)} />
              <div className="absolute right-0 mt-2 w-32 bg-[#1c1c22] border border-zinc-700 rounded-xl shadow-2xl z-50 p-1.5 flex flex-col">
                {RANGES.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => {
                      setRange(r.value);
                      setDropdownOpen(false);
                    }}
                    className={`text-left px-3 py-1.5 rounded-lg text-xs transition-colors ${
                      range === r.value
                        ? "text-white bg-[#2c2c36] font-semibold"
                        : "text-zinc-300 hover:bg-[#25252e] hover:text-white"
                    }`}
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
      <div className="h-[225px] w-full bg-[#111115] rounded-b-xl px-2 pb-2 pt-1 relative z-10">
        {loading && data.length === 0 ? (
          <div className="w-full h-full flex items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-600" />
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {chartStyle === "area" ? (
              <AreaChart data={data} margin={{ top: 20, right: 12, left: -14, bottom: 2 }}>
                <defs>
                  <linearGradient id={`grad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#24242d" />
                <XAxis dataKey="date" tickFormatter={formatXAxis} stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} dy={8} minTickGap={28} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  content={
                    <SharedTooltip
                      color={color}
                      range={range}
                      valueLabel={metric === "tokens" ? "Tokens" : "Requests"}
                    />
                  }
                  cursor={{ stroke: color, strokeWidth: 1, strokeOpacity: 0.3, strokeDasharray: "4 3" }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke={color}
                  strokeWidth={2.2}
                  fillOpacity={1}
                  fill={`url(#grad-${gradId})`}
                  animationDuration={700}
                  activeDot={{ r: 4.5, strokeWidth: 1.5, stroke: "#111115", fill: color }}
                />
              </AreaChart>
            ) : chartStyle === "blocks" ? (
              <BarChart data={data} margin={{ top: 16, right: 12, left: -14, bottom: 2 }} barCategoryGap="18%">
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#24242d" />
                <XAxis dataKey="date" tickFormatter={formatXAxis} stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} dy={8} minTickGap={28} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip content={<SharedTooltip color={color} range={range} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                <Bar dataKey="value" shape={<SquareBlockBar fill={color} />} radius={[2, 2, 0, 0]}>
                  {data.map((_, i) => (
                    <Cell key={i} fill={color} />
                  ))}
                </Bar>
              </BarChart>
            ) : chartStyle === "bars-line" ? (
              <ComposedChart data={data} margin={{ top: 20, right: 12, left: -14, bottom: 2 }}>
                <defs>
                  <linearGradient id={`bar-grad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={0.55} />
                    <stop offset="100%" stopColor={color} stopOpacity={0.12} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#24242d" />
                <XAxis dataKey="date" tickFormatter={formatXAxis} stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} dy={8} minTickGap={28} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip content={<SharedTooltip color={color} range={range} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                <Bar dataKey="value" fill={`url(#bar-grad-${gradId})`} radius={[3, 3, 0, 0]} barSize={10} />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke={color}
                  strokeWidth={2.2}
                  dot={false}
                  activeDot={{ r: 4.5, fill: color, strokeWidth: 1.5, stroke: "#111115" }}
                />
              </ComposedChart>
            ) : (
              <AreaChart data={data} margin={{ top: 20, right: 12, left: -14, bottom: 2 }}>
                <defs>
                  <linearGradient id={`step-grad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#24242d" />
                <XAxis dataKey="date" tickFormatter={formatXAxis} stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} dy={8} minTickGap={28} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip content={<SharedTooltip color={color} range={range} />} cursor={{ stroke: color, strokeWidth: 1, strokeOpacity: 0.25, strokeDasharray: "4 3" }} />
                <Area
                  type="stepAfter"
                  dataKey="value"
                  stroke={color}
                  strokeWidth={2}
                  fillOpacity={1}
                  fill={`url(#step-grad-${gradId})`}
                  animationDuration={700}
                  dot={<StepDot fill={color} />}
                  activeDot={{ r: 5, fill: color, strokeWidth: 1.5, stroke: "#111115" }}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

export default function UsagesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center items-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-zinc-500" />
        </div>
      }
    >
      <UsagesContent />
    </Suspense>
  );
}

function UsagesContent() {
  const searchParams = useSearchParams();
  const projectId = searchParams?.get("projectId");

  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(true);
  const [activityPage, setActivityPage] = useState(1);
  const [activityFilter, setActivityFilter] = useState("all");
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 15,
    totalItems: 0,
    totalPages: 1,
  });

  useEffect(() => {
    setActivityPage(1);
  }, [projectId, activityFilter]);

  const fetchRecentActivity = useCallback(async () => {
    setLoadingActivity(true);
    try {
      const params = new URLSearchParams();
      if (projectId) params.set("projectId", projectId);
      params.set("feature", "total");
      params.set("range", "30d");
      params.set("page", String(activityPage));
      params.set("limit", "15");
      if (activityFilter !== "all") params.set("activityFeature", activityFilter);

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/projects/usage/ai?${params.toString()}`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setRecentActivity(data.recentActivity || []);
          if (data.activityPagination) setPagination(data.activityPagination);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingActivity(false);
    }
  }, [projectId, activityPage, activityFilter]);

  useEffect(() => {
    fetchRecentActivity();
  }, [fetchRecentActivity]);

  const formatDateTime = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const startItem = pagination.totalItems === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.totalItems, pagination.page * pagination.limit);

  return (
    <div className="w-full flex flex-col min-h-full bg-black font-sans">
      <div className="p-6 sm:p-8 w-full flex-1">
        <div className="max-w-[1440px] w-full mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-7">
            <div>
              <h1 className="text-[28px] font-semibold text-white mb-1 tracking-tight">AI Observability</h1>
              <p className="text-zinc-400 text-[15px]">
                Monitor your AI code reviews, security scans, chat sessions, build diagnostics, and analytics usage.
              </p>
            </div>
            <span className="self-start sm:self-auto px-3 py-1 rounded-md border border-zinc-800 bg-[#141418] text-[12.5px] font-medium text-zinc-300">
              Retention: Last 30 Days (TTL)
            </span>
          </div>

          {/* ── 8 Charts covering all AI Capabilities (4 rows × 2 cols) ── */}
          <div className="w-full mb-10 grid grid-cols-1 lg:grid-cols-2 gap-6 relative">
            <MetricChart
              title="Total AI Executions"
              feature="total"
              projectId={projectId}
              color="#ffffff"
              chartStyle="area"
            />
            <MetricChart
              title="Tokens Metered"
              feature="total"
              metric="tokens"
              projectId={projectId}
              color="#14b8a6"
              chartStyle="area"
            />
            <MetricChart
              title="PR Code Reviews"
              feature="pr_code_review"
              projectId={projectId}
              color="#38bdf8"
              chartStyle="bars-line"
            />
            <MetricChart
              title="Deep Security Scans"
              feature="security_scan"
              projectId={projectId}
              color="#f43f5e"
              chartStyle="area"
            />
            <MetricChart
              title="Agent Chat Sessions"
              feature="agent_chat"
              projectId={projectId}
              color="#818cf8"
              chartStyle="blocks"
            />
            <MetricChart
              title="Auto Fix PRs"
              feature="auto_pr_fix"
              projectId={projectId}
              color="#22c55e"
              chartStyle="blocks"
            />
            <MetricChart
              title="Build Error Analysis"
              feature="deployment_analysis"
              projectId={projectId}
              color="#f97316"
              chartStyle="bars-line"
            />
            <MetricChart
              title="Analytics Insights"
              feature="analytics_insight"
              projectId={projectId}
              color="#a855f7"
              chartStyle="step"
            />
          </div>

          {/* ── Recent AI Activity table (15 per page, 30d TTL) ── */}
          <div className="w-full border border-zinc-800 bg-[#141418] rounded-xl overflow-hidden mb-12">
            <div className="px-6 py-4 border-b border-zinc-800 bg-[#191920] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Activity className="h-5 w-5 text-zinc-300" />
                <h3 className="text-[16px] font-semibold text-white tracking-tight">Recent AI Activity</h3>
                <span className="px-2 py-0.5 rounded-md border border-zinc-700 bg-[#22222b] text-[12px] font-semibold text-zinc-200">
                  {pagination.totalItems}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <select
                  value={activityFilter}
                  onChange={(e) => setActivityFilter(e.target.value)}
                  className="h-9 rounded-lg border border-zinc-700 bg-[#141418] px-3 text-[13px] font-medium text-zinc-100 focus:outline-none focus:border-zinc-500"
                >
                  <option value="all">All Actions</option>
                  <option value="pr_code_review">PR Code Review</option>
                  <option value="security_scan">Deep Security Scan</option>
                  <option value="agent_chat">Agent Chat</option>
                  <option value="auto_pr_fix">Auto Fix PR</option>
                  <option value="deployment_analysis">Build Error Analysis</option>
                  <option value="analytics_insight">Analytics Insight</option>
                </select>
              </div>
            </div>

            {loadingActivity ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
              </div>
            ) : recentActivity.length > 0 ? (
              <>
                <div className="overflow-x-auto bg-[#111115]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800 bg-[#16161c]">
                        <th className="py-3 px-6 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                          Timestamp
                        </th>
                        <th className="py-3 px-6 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                          Project
                        </th>
                        <th className="py-3 px-6 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                          Action
                        </th>
                        <th className="py-3 px-6 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                          Tokens / Model
                        </th>
                        <th className="py-3 px-6 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/80">
                      {recentActivity.map((activity: any) => {
                        const meta = FEATURE_META[activity.feature] || {
                          label: activity.feature,
                          badgeClass: "bg-[#202028] text-zinc-200 border-zinc-700",
                        };
                        return (
                          <tr key={activity._id} className="hover:bg-[#17171d] transition-colors">
                            <td className="py-3.5 px-6 text-[13.5px] text-zinc-300 whitespace-nowrap">
                              {formatDateTime(activity.createdAt)}
                            </td>
                            <td className="py-3.5 px-6">
                              {activity.projectId ? (
                                <div className="flex flex-col">
                                  <span className="text-[14px] font-medium text-white">
                                    {activity.projectId.repoName}
                                  </span>
                                  <span className="text-[12px] text-zinc-400">
                                    {activity.projectId.repoFullName}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[13.5px] text-zinc-400">Workspace</span>
                              )}
                            </td>
                            <td className="py-3.5 px-6">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-md text-[12px] font-semibold border ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                            </td>
                            <td className="py-3.5 px-6 text-[13px] text-zinc-300 whitespace-nowrap">
                              {(activity.tokensUsed || 0) > 0
                                ? `${Number(activity.tokensUsed).toLocaleString()} tok`
                                : "Standard run"}
                              {activity.model ? (
                                <span className="text-zinc-500"> · {activity.model}</span>
                              ) : null}
                            </td>
                            <td className="py-3.5 px-6">
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-emerald-400" />
                                <span className="text-[13.5px] text-zinc-200 font-medium">Completed</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar (15 per page) */}
                <div className="px-6 py-3.5 border-t border-zinc-800 bg-[#16161c] flex flex-wrap items-center justify-between gap-3 text-[13px] text-zinc-400">
                  <span>
                    Showing <strong className="text-white">{startItem}</strong>–
                    <strong className="text-white">{endItem}</strong> of{" "}
                    <strong className="text-white">{pagination.totalItems}</strong> events (last 30 days)
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={pagination.page <= 1 || loadingActivity}
                      onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                      className="h-8 px-3 rounded-lg border border-zinc-700 bg-[#1f1f27] hover:bg-[#292935] text-zinc-100 font-medium inline-flex items-center gap-1 disabled:opacity-40 transition-colors"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </button>
                    <span className="px-2.5 text-zinc-200 font-medium">
                      Page {pagination.page} of {pagination.totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={pagination.page >= pagination.totalPages || loadingActivity}
                      onClick={() => setActivityPage((p) => Math.min(pagination.totalPages, p + 1))}
                      className="h-8 px-3 rounded-lg border border-zinc-700 bg-[#1f1f27] hover:bg-[#292935] text-zinc-100 font-medium inline-flex items-center gap-1 disabled:opacity-40 transition-colors"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-12 flex flex-col items-center justify-center text-center bg-[#111115]">
                <Bot className="h-10 w-10 text-zinc-600 mb-3" />
                <p className="text-zinc-200 font-medium">No recent AI activity found</p>
                <p className="text-xs text-zinc-500 mt-1">
                  Activities will appear here once you run PR reviews, Security scans, Agent chat, or AI diagnostics.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
