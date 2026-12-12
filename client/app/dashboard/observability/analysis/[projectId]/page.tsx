"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import {
  LineChart,
  Activity,
  Clock,
  AlertTriangle,
  BarChart2,
  PieChart as PieChartIcon,
  Database,
  RefreshCw,
  CheckCircle2,
  Layers,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
  ReferenceLine,
} from "recharts";
import { ObservabilitySetup } from "@/components/observability/ObservabilitySetup";

const RUNTIME_META: Record<string, { label: string; color: string }> = {
  nodejs: { label: "Node.js", color: "#10b981" },
  browser: { label: "Browser SPA", color: "#38bdf8" },
  edge: { label: "Edge Runtime", color: "#a78bfa" },
  python: { label: "Python", color: "#f59e0b" },
  go: { label: "Go", color: "#06b6d4" },
  java: { label: "Java / JVM", color: "#fb7185" },
  backend_app: { label: "Backend API (No Probes)", color: "#818cf8" },
};

const FALLBACK_PALETTE = ["#818cf8", "#34d399", "#38bdf8", "#f59e0b", "#f472b6"];

function getStatusColor(code: string) {
  const num = parseInt(code, 10);
  if (num >= 500 || code === "ERROR") return "#ef4444";
  if (num >= 400) return "#f59e0b";
  if (num >= 300) return "#38bdf8";
  if (num >= 200) return "#10b981";
  return "#71717a";
}

function formatMs(ms?: number) {
  const val = Number(ms || 0);
  if (val > 0 && val < 1) return "<1 ms";
  if (val >= 1000) return `${(val / 1000).toFixed(2)}s`;
  return `${Math.round(val).toLocaleString()} ms`;
}

function parseUtcBucket(bucket: string) {
  const s = String(bucket || "").trim();
  if (!s) return new Date();
  if (s.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(s)) return new Date(s);
  return new Date(`${s.replace(" ", "T")}Z`);
}

function formatRuntimeLabel(rt: string) {
  if (RUNTIME_META[rt]) return RUNTIME_META[rt].label;
  if (rt.startsWith("db:")) return `DB (${rt.slice(3)})`;
  return rt;
}

export default function AnalysisDashboard() {
  const params = useParams();
  const projectId = params.projectId as string;
  const [window, setWindow] = useState<"1h" | "24h" | "7d">("24h");
  const [trafficMode, setTrafficMode] = useState<"volume" | "latency" | "errors">("volume");
  const [data, setData] = useState<any>(null);
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalysis = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const [res, projectRes] = await Promise.all([
          fetch(
            `${process.env.NEXT_PUBLIC_API_URL || ""}/api/observability/analysis/dashboard?projectId=${projectId}&window=${window}`,
            { credentials: "include" }
          ),
          fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/projects/${projectId}`, {
            credentials: "include",
          }),
        ]);
        if (res.ok) {
          setData(await res.json());
        } else {
          setError(`Analytics API error: ${res.statusText}`);
        }
        if (projectRes.ok) {
          setProject(await projectRes.json());
        }
      } catch (err: any) {
        console.error(err);
        setError(err.message || "Failed to fetch analytics");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [projectId, window]
  );

  useEffect(() => {
    void fetchAnalysis(false);
  }, [fetchAnalysis]);

  const { runtimes, trafficChartData, runtimeTotals, peakBucketValue, avgBucketValue } = useMemo(() => {
    if (!data?.traffic || !Array.isArray(data.traffic)) {
      return {
        runtimes: [] as string[],
        trafficChartData: [] as any[],
        runtimeTotals: {} as Record<string, number>,
        peakBucketValue: 0,
        avgBucketValue: 0,
      };
    }
    const rtSet = new Set<string>();
    const bucketMap = new Map<string, any>();
    const totals: Record<string, number> = {};

    for (const t of data.traffic) {
      const rt = String(t.runtime || "nodejs");
      rtSet.add(rt);
      if (!bucketMap.has(t.bucket)) {
        const d = parseUtcBucket(t.bucket);
        const label =
          window === "7d"
            ? d.toLocaleDateString([], { month: "short", day: "numeric" })
            : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const fullTime = d.toLocaleString([], {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
        bucketMap.set(t.bucket, { rawBucket: t.bucket, time: label, fullTime });
      }
      const row = bucketMap.get(t.bucket);
      const val =
        trafficMode === "volume"
          ? Number(t.volume || 0)
          : trafficMode === "latency"
          ? Math.round(Number(t.avg_latency || 0))
          : Number(t.errors || 0);
      row[rt] = val;
      totals[rt] = (totals[rt] || 0) + val;
    }

    const rts = Array.from(rtSet);
    let peak = 0;
    let sumTotals = 0;
    const chartRows = Array.from(bucketMap.values()).map((r) => {
      let bucketSum = 0;
      let maxBucketMetric = 0;
      for (const rt of rts) {
        if (r[rt] === undefined) r[rt] = 0;
        bucketSum += Number(r[rt] || 0);
        maxBucketMetric = Math.max(maxBucketMetric, Number(r[rt] || 0));
      }
      const compareVal = trafficMode === "latency" ? maxBucketMetric : bucketSum;
      if (compareVal > peak) peak = compareVal;
      sumTotals += bucketSum;
      return r;
    });

    const avgVal = chartRows.length > 0 ? sumTotals / chartRows.length : 0;

    return {
      runtimes: rts,
      trafficChartData: chartRows,
      runtimeTotals: totals,
      peakBucketValue: peak,
      avgBucketValue: Math.round(avgVal),
    };
  }, [data?.traffic, trafficMode, window]);

  if (loading) {
    return (
      <div className="min-h-full bg-black text-white p-4 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-5">
          <div className="space-y-2">
            <div className="h-3 w-32 bg-zinc-800 rounded animate-pulse" />
            <div className="h-8 w-72 bg-zinc-800 rounded animate-pulse" />
          </div>
          <div className="h-9 w-56 bg-zinc-800 rounded-lg animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 bg-[#18181d] border border-zinc-700/80 rounded-2xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 h-[380px] bg-[#18181d] border border-zinc-700/80 rounded-2xl animate-pulse" />
          <div className="h-[380px] bg-[#18181d] border border-zinc-700/80 rounded-2xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (project && !project.observability?.verified) {
    return (
      <div className="min-h-full bg-black text-zinc-200 p-6 pt-10 pb-24">
        <ObservabilitySetup project={project} onVerified={() => void fetchAnalysis(true)} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-black flex flex-col items-center justify-center text-zinc-400 gap-4 p-6">
        <AlertTriangle className="h-10 w-10 text-red-400" />
        <p className="text-sm text-zinc-200">Failed to load telemetry analysis.</p>
        {error && (
          <p className="text-xs text-red-300 font-mono bg-red-500/10 border border-red-500/30 px-3 py-1.5 rounded-lg">
            {error}
          </p>
        )}
        <button
          onClick={() => void fetchAnalysis(true)}
          className="px-4 py-2 text-xs font-medium rounded-lg bg-[#272730] border border-zinc-600/80 text-white hover:bg-[#31313c] transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  const summary = data.summary || {};
  const totalReqs = Number(summary.totalRequests || 0);
  const appReqs = Number(summary.appRequests || 0);
  const probeReqs = Number(summary.probeRequests || 0);
  const successCnt = Number(summary.successCount || 0);
  const clientErrs = Number(summary.clientErrorCount || 0);
  const serverErrs = Number(summary.serverErrorCount || 0);
  const successRate = totalReqs > 0 ? (successCnt / totalReqs) * 100 : 100;

  const statusRows = (data.status || []).map((s: any) => ({
    code: String(s.code),
    count: Number(s.count || 0),
  }));
  const statusTotal = statusRows.reduce((acc: number, s: any) => acc + s.count, 0);

  const latencyRows = (data.latency || []).map((l: any) => ({
    ...l,
    label: formatRuntimeLabel(String(l.runtime || "nodejs")),
    p50: Math.round(Number(l.p50 || 0) * 10) / 10,
    p90: Math.round(Number(l.p90 || 0) * 10) / 10,
    p95: Math.round(Number(l.p95 || 0) * 10) / 10,
    p99: Math.round(Number(l.p99 || 0) * 10) / 10,
  }));

  return (
    <div className="min-h-full bg-black text-zinc-100 p-4 sm:p-8 pb-20 space-y-6">
      {/* HEADER */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
            Telemetry Intelligence
          </span>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-3 mt-1.5">
            <span className="w-9 h-9 rounded-lg bg-[#18181b] border border-zinc-700/80 flex items-center justify-center shrink-0">
              <LineChart className="h-4 w-4 text-zinc-100" />
            </span>
            Advanced Telemetry Analysis
          </h1>
          <p className="text-sm text-zinc-400 mt-1.5">
            Unfiltered OpenTelemetry throughput, status codes, percentile latency, and database performance
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          <div className="inline-flex items-center gap-1 bg-[#18181d] border border-zinc-700/80 p-1 rounded-xl">
            {(["1h", "24h", "7d"] as const).map((w) => (
              <button
                key={w}
                onClick={() => setWindow(w)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  window === w
                    ? "bg-[#272730] text-white border border-zinc-600/80"
                    : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                }`}
              >
                {w === "1h" ? "Last Hour" : w === "24h" ? "Last 24h" : "Last 7 Days"}
              </button>
            ))}
          </div>

          <button
            onClick={() => void fetchAnalysis(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-[#272730] border border-zinc-600/80 text-zinc-100 hover:bg-[#31313c] hover:border-zinc-500 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Syncing..." : "Refresh"}
          </button>
        </div>
      </header>

      {/* KPI STRIP */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-medium">
            <span>HTTP Requests</span>
            <Activity className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2">
            <p className="text-2xl font-bold text-white tabular-nums">
              {totalReqs.toLocaleString()}
            </p>
            <p className="text-xs text-zinc-400 mt-1">
              {appReqs.toLocaleString()} app · {probeReqs.toLocaleString()} probes/preflight
            </p>
          </div>
        </div>

        <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-medium">
            <span>Success Rate (2xx–3xx)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2">
            <p className="text-2xl font-bold text-white tabular-nums">
              {successRate.toFixed(2)}%
            </p>
            <p className="text-xs text-zinc-400 mt-1">
              4xx: <span className="text-amber-300 font-medium">{clientErrs}</span> · 5xx:{" "}
              <span className="text-red-400 font-medium">{serverErrs}</span>
            </p>
          </div>
        </div>

        <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-medium">
            <span>P95 / P99 Latency</span>
            <Clock className="w-4 h-4 text-sky-400" />
          </div>
          <div className="mt-2">
            <p className="text-2xl font-bold text-white tabular-nums">
              {formatMs(summary.p95Latency)}
            </p>
            <p className="text-xs text-zinc-400 mt-1">
              Avg {formatMs(summary.avgLatency)} · P99 {formatMs(summary.p99Latency)}
            </p>
          </div>
        </div>

        <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-medium">
            <span>Database Operations</span>
            <Database className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2">
            <p className="text-2xl font-bold text-white tabular-nums">
              {Number(summary.dbOps || 0).toLocaleString()}
            </p>
            <p className="text-xs text-zinc-400 mt-1">
              Avg query time: {formatMs(summary.dbAvgLatency)}
            </p>
          </div>
        </div>
      </section>

      {/* TOP ROW: TRAFFIC & RESPONSE CODES */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* TRAFFIC / LATENCY / ERRORS TIMESERIES */}
        <div className="lg:col-span-2 bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 bg-[#21212a] border-b border-zinc-700/75 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-400" />
              Traffic &amp; Runtime Telemetry
            </h3>
            <div className="inline-flex items-center rounded-lg bg-[#18181d] border border-zinc-700/80 p-0.5 gap-0.5">
              {(
                [
                  { id: "volume", label: "Requests" },
                  { id: "latency", label: "Avg Latency" },
                  { id: "errors", label: "4xx/5xx Errors" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setTrafficMode(m.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    trafficMode === m.id
                      ? "bg-[#272730] text-white border border-zinc-600/80"
                      : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 flex-1 flex flex-col gap-4 bg-[#141418]">
            {trafficChartData.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#1b1b22] border border-zinc-800/90 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  {runtimes.map((rt, idx) => {
                    const color =
                      RUNTIME_META[rt]?.color || FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length];
                    return (
                      <div key={rt} className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                        <span className="text-zinc-300 font-medium">{formatRuntimeLabel(rt)}</span>
                        {trafficMode !== "latency" && (
                          <span className="text-white font-semibold tabular-nums">
                            {(runtimeTotals[rt] || 0).toLocaleString()}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center gap-4 text-[11px] text-zinc-400 tabular-nums">
                  <span>
                    Peak:{" "}
                    <strong className="text-zinc-100">
                      {peakBucketValue.toLocaleString()}
                      {trafficMode === "latency" ? " ms" : ""}
                    </strong>
                  </span>
                  {trafficMode !== "latency" && (
                    <span>
                      Avg/bucket:{" "}
                      <strong className="text-zinc-100">{avgBucketValue.toLocaleString()}</strong>
                    </span>
                  )}
                </div>
              </div>
            )}

            {trafficChartData.length > 0 ? (
              <div className="flex-1 min-h-[380px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trafficChartData} margin={{ top: 12, right: 14, left: -8, bottom: 4 }}>
                    <defs>
                      {runtimes.map((rt, idx) => {
                        const color =
                          RUNTIME_META[rt]?.color || FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length];
                        const gradId = `traffic-grad-${rt.replace(/[^a-zA-Z0-9_-]/g, "")}`;
                        return (
                          <linearGradient key={rt} id={gradId} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={color} stopOpacity={0.36} />
                            <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                          </linearGradient>
                        );
                      })}
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#24242d" vertical={false} />
                    <XAxis
                      dataKey="time"
                      stroke="#52525b"
                      tick={{ fill: "#71717a", fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      tickMargin={10}
                      minTickGap={26}
                    />
                    <YAxis
                      stroke="#52525b"
                      tick={{ fill: "#71717a", fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      unit={trafficMode === "latency" ? "ms" : ""}
                    />
                    {trafficMode === "volume" && avgBucketValue > 0 && (
                      <ReferenceLine
                        y={avgBucketValue}
                        stroke="#52525b"
                        strokeDasharray="4 4"
                        label={{
                          value: `avg ${avgBucketValue}`,
                          position: "insideTopRight",
                          fill: "#a1a1aa",
                          fontSize: 10,
                        }}
                      />
                    )}
                    <Tooltip
                      cursor={{ stroke: "#52525b", strokeWidth: 1, strokeDasharray: "4 4" }}
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const row = payload[0]?.payload;
                        return (
                          <div className="bg-[#1e1e26] border border-zinc-600/80 rounded-xl px-3.5 py-2.5 text-xs shadow-2xl space-y-1.5">
                            <p className="text-zinc-400 font-medium">{row?.fullTime || row?.time}</p>
                            {payload.map((entry: any) => (
                              <div key={entry.dataKey} className="flex items-center justify-between gap-5">
                                <span className="flex items-center gap-1.5 text-zinc-200">
                                  <span
                                    className="w-2 h-2 rounded-full"
                                    style={{ backgroundColor: entry.color }}
                                  />
                                  {entry.name}
                                </span>
                                <span className="font-semibold text-white tabular-nums">
                                  {Number(entry.value || 0).toLocaleString()}
                                  {trafficMode === "latency" ? " ms" : ""}
                                </span>
                              </div>
                            ))}
                          </div>
                        );
                      }}
                    />
                    <Legend iconType="circle" wrapperStyle={{ paddingTop: "12px", fontSize: "12px" }} />
                    {runtimes.map((rt, idx) => {
                      const color =
                        RUNTIME_META[rt]?.color || FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length];
                      const gradId = `traffic-grad-${rt.replace(/[^a-zA-Z0-9_-]/g, "")}`;
                      return (
                        <Area
                          key={rt}
                          type="monotone"
                          dataKey={rt}
                          name={formatRuntimeLabel(rt)}
                          stroke={color}
                          strokeWidth={2.2}
                          fillOpacity={1}
                          fill={`url(#${gradId})`}
                          dot={{ r: 2.5, fill: color, strokeWidth: 0 }}
                          activeDot={{ r: 5, fill: "#ffffff", stroke: color, strokeWidth: 2 }}
                        />
                      );
                    })}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex-1 min-h-[380px] flex items-center justify-center text-sm text-zinc-500">
                No HTTP traffic recorded in this time window.
              </div>
            )}
          </div>
        </div>

        {/* STATUS CODE DISTRIBUTION */}
        <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <PieChartIcon className="h-4 w-4 text-emerald-400" />
              HTTP Response Codes
            </h3>
            <span className="text-xs text-zinc-400 tabular-nums">
              {statusTotal.toLocaleString()} total
            </span>
          </div>

          <div className="p-5 flex-1 flex flex-col justify-between bg-[#141418]">
            {statusRows.length > 0 ? (
              <>
                <div className="relative h-[230px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusRows}
                        cx="50%"
                        cy="50%"
                        innerRadius={64}
                        outerRadius={90}
                        paddingAngle={3}
                        dataKey="count"
                        nameKey="code"
                        stroke="none"
                      >
                        {statusRows.map((entry: any, index: number) => (
                          <Cell key={`cell-${index}`} fill={getStatusColor(entry.code)} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#1e1e26",
                          border: "1px solid #52525b",
                          borderRadius: "10px",
                        }}
                        itemStyle={{ color: "#f4f4f5", fontSize: "12px", fontWeight: 600 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-lg font-bold text-white tabular-nums">
                      {successRate.toFixed(1)}%
                    </span>
                    <span className="text-[10px] uppercase tracking-wider text-zinc-400">2xx–3xx</span>
                  </div>
                </div>

                <div className="space-y-1.5 mt-2">
                  {statusRows.slice(0, 6).map((s: any) => {
                    const pct = statusTotal > 0 ? (s.count / statusTotal) * 100 : 0;
                    const c = getStatusColor(s.code);
                    return (
                      <div
                        key={s.code}
                        className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-[#1c1c22] border border-zinc-800/80"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c }} />
                          <span className="font-semibold text-zinc-100">HTTP {s.code}</span>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="text-zinc-400">{pct.toFixed(1)}%</span>
                          <span className="font-semibold text-zinc-100">{s.count.toLocaleString()}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="h-[280px] flex items-center justify-center text-zinc-500 text-sm">
                No HTTP status data available
              </div>
            )}
          </div>
        </div>
      </section>

      {/* MIDDLE ROW: LATENCY BY TIER, SLOWEST ENDPOINTS, TOP ERRORS */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* LATENCY PERCENTILES BY RUNTIME / TIER */}
        <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-sky-400" />
              Latency by Tier (P50 vs P90)
            </h3>
          </div>
          <div className="p-5 flex-1 flex flex-col justify-between bg-[#141418]">
            {latencyRows.length > 0 ? (
              <>
                <div className="h-[235px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={latencyRows} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#24242d" horizontal={false} />
                      <XAxis type="number" stroke="#52525b" tick={{ fill: "#71717a", fontSize: 11 }} tickLine={false} axisLine={false} unit="ms" />
                      <YAxis dataKey="label" type="category" width={118} stroke="#52525b" tick={{ fill: "#d4d4d8", fontSize: 11 }} tickLine={false} axisLine={false} />
                      <Tooltip
                        cursor={{ fill: "rgba(255,255,255,0.03)" }}
                        contentStyle={{
                          backgroundColor: "#1e1e26",
                          border: "1px solid #52525b",
                          borderRadius: "10px",
                        }}
                        itemStyle={{ fontSize: "12px" }}
                      />
                      <Legend iconType="circle" wrapperStyle={{ paddingTop: "8px", fontSize: "11px" }} />
                      <Bar dataKey="p90" name="P90 (ms)" fill="#6366f1" radius={[0, 4, 4, 0]} barSize={12} />
                      <Bar dataKey="p50" name="P50 (ms)" fill="#38bdf8" radius={[0, 4, 4, 0]} barSize={12} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-1.5 mt-3">
                  {latencyRows.map((l: any) => (
                    <div
                      key={l.runtime}
                      className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-[#1c1c22] border border-zinc-800/80 tabular-nums"
                    >
                      <span className="text-zinc-200 font-medium truncate pr-2">{l.label}</span>
                      <span className="text-zinc-400 shrink-0">
                        P50 <strong className="text-zinc-100">{formatMs(l.p50)}</strong> · P95{" "}
                        <strong className="text-zinc-100">{formatMs(l.p95)}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="h-[240px] flex items-center justify-center text-sm text-zinc-500">
                No percentile data recorded yet
              </div>
            )}
          </div>
        </div>

        {/* TOP SLOWEST ENDPOINTS */}
        <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-amber-400" />
              Slowest Endpoints
            </h3>
            <span className="text-[11px] text-zinc-400">Sorted by real P90</span>
          </div>
          <div className="p-4 flex-1 overflow-auto max-h-[340px] bg-[#141418]">
            {(data.slowest || []).length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-sm text-zinc-500">
                No endpoint latency data in this window
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/80">
                {data.slowest.map((s: any, i: number) => (
                  <div key={i} className="py-2.5 px-2 hover:bg-[#1c1c22] rounded-lg transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded bg-[#272730] border border-zinc-600/80 text-zinc-200">
                          {s.method}
                        </span>
                        <span className="truncate text-xs text-zinc-100 font-medium" title={s.endpoint}>
                          {s.endpoint}
                        </span>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-amber-300 tabular-nums">
                        {formatMs(s.p90_latency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 mt-1 tabular-nums">
                      <span className="truncate">{s.svc}</span>
                      <span>
                        {s.hits} hits · P50 {formatMs(s.p50_latency)} · P95 {formatMs(s.p95_latency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* TOP ERRORED ENDPOINTS */}
        <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-400" />
              Top Errored Endpoints
            </h3>
            <span className="text-[11px] text-zinc-400">4xx &amp; 5xx</span>
          </div>
          <div className="p-4 flex-1 overflow-auto max-h-[340px] bg-[#141418]">
            {(data.errors || []).length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-sm text-zinc-500">
                No 4xx/5xx errors detected in this window
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/80">
                {data.errors.map((e: any, i: number) => {
                  const errRate = e.hits > 0 ? (e.error_count / e.hits) * 100 : 0;
                  const isServerErr = Number(e.server_errors || 0) > 0;
                  return (
                    <div key={i} className="py-2.5 px-2 hover:bg-[#1c1c22] rounded-lg transition-colors">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded bg-[#272730] border border-zinc-600/80 text-zinc-200">
                            {e.method}
                          </span>
                          <span className="truncate text-xs text-zinc-100 font-medium" title={e.endpoint}>
                            {e.endpoint}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 text-xs font-semibold tabular-nums ${
                            isServerErr ? "text-red-400" : "text-amber-300"
                          }`}
                        >
                          {e.error_count} ({errRate.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-400 mt-1">
                        <span className="truncate">{e.svc}</span>
                        <div className="flex items-center gap-1">
                          {(e.error_codes || []).map((code: string) => (
                            <span
                              key={code}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                parseInt(code, 10) >= 500
                                  ? "bg-red-500/15 text-red-300 border border-red-500/30"
                                  : "bg-amber-500/15 text-amber-200 border border-amber-500/30"
                              }`}
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* DATABASE OPERATIONS TABLE */}
      {(data.database || []).length > 0 && (
        <section className="bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Database className="h-4 w-4 text-emerald-400" />
              Database Query &amp; Connection Breakdown
            </h3>
            <span className="text-xs text-zinc-400 tabular-nums">
              {Number(summary.dbOps || 0).toLocaleString()} total ops
            </span>
          </div>
          <div className="overflow-x-auto bg-[#141418]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[11px] text-zinc-400 uppercase font-semibold border-b border-zinc-800 bg-[#1a1a20]">
                  <th className="py-3 px-5">System</th>
                  <th className="py-3 px-5">Operation</th>
                  <th className="py-3 px-5 text-right">Calls</th>
                  <th className="py-3 px-5 text-right">Avg</th>
                  <th className="py-3 px-5 text-right">P50</th>
                  <th className="py-3 px-5 text-right">P95</th>
                  <th className="py-3 px-5 text-right">Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 text-xs tabular-nums">
                {data.database.map((dbRow: any, idx: number) => (
                  <tr key={idx} className="hover:bg-[#1c1c22] transition-colors">
                    <td className="py-3 px-5">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-semibold uppercase text-[10px]">
                        {dbRow.db_system}
                      </span>
                    </td>
                    <td className="py-3 px-5 font-medium text-zinc-100">{dbRow.operation}</td>
                    <td className="py-3 px-5 text-right font-semibold text-zinc-100">
                      {dbRow.hits.toLocaleString()}
                    </td>
                    <td className="py-3 px-5 text-right text-zinc-300">
                      {formatMs(dbRow.avg_latency)}
                    </td>
                    <td className="py-3 px-5 text-right text-zinc-300">
                      {formatMs(dbRow.p50_latency)}
                    </td>
                    <td className="py-3 px-5 text-right text-amber-300 font-medium">
                      {formatMs(dbRow.p95_latency)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <span className={dbRow.errors > 0 ? "text-red-400 font-semibold" : "text-emerald-400"}>
                        {dbRow.errors}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
