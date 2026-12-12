"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Loader2,
  Activity,
  Server,
  Cpu,
  HardDrive,
  Network,
  Calendar,
  Filter,
  ChevronDown,
  ChevronUp,
  Globe,
  ArrowRight,
  RefreshCw,
  Terminal,
  Maximize2,
  Minimize2,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { ObservabilitySetup } from "@/components/observability/ObservabilitySetup";

const CPU_COLORS = ["#f87171", "#60a5fa", "#34d399", "#fbbf24", "#c084fc"];
const MEM_COLORS = ["#22d3ee", "#a3e635", "#f472b6", "#818cf8", "#fb923c"];
const PROC_COLORS = ["#34d399", "#38bdf8", "#a78bfa", "#fbbf24", "#fb7185"];
const NET_COLORS = ["#818cf8", "#34d399", "#f59e0b", "#38bdf8", "#fb7185"];
const INITIAL_REPLICA_COUNT = 5;

function parseChTimestamp(timeKey: string): Date {
  if (typeof timeKey === "string" && !timeKey.endsWith("Z") && !timeKey.includes("+")) {
    return new Date(timeKey.replace(" ", "T") + "Z");
  }
  return new Date(timeKey);
}

export default function InfrastructurePage() {
  const params = useParams();
  const projectId = params.id as string;
  const apiBase = process.env.NEXT_PUBLIC_API_URL || "";

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [metricsData, setMetricsData] = useState<any[]>([]);
  const [summaryNodes, setSummaryNodes] = useState<any[]>([]);
  const [totalHttpRequests, setTotalHttpRequests] = useState(0);
  const [project, setProject] = useState<any>(null);

  const [timeRange, setTimeRange] = useState(6); // hours
  const [groupBy, setGroupBy] = useState("k8s_pod_name");
  const [memChartMode, setMemChartMode] = useState<"bytes" | "percent">("bytes");
  const [cpuChartMode, setCpuChartMode] = useState<"host" | "process">("host");
  const [netChartMode, setNetChartMode] = useState<"http" | "io">("http");
  const [isGroupDropdownOpen, setIsGroupDropdownOpen] = useState(false);
  const [isTimeDropdownOpen, setIsTimeDropdownOpen] = useState(false);
  const [showAllReplicas, setShowAllReplicas] = useState(false);
  const [upperExpanded, setUpperExpanded] = useState(true);
  const [lowerExpanded, setLowerExpanded] = useState(true);

  const isFrontendOnly = Boolean(
    project &&
      ((project.configuration?.backendPlatform === "none" &&
        project.configuration?.frontendPlatform &&
        project.configuration.frontendPlatform !== "none") ||
        (project.analysis?.frontend?.present && !project.analysis?.backend?.present))
  );

  const fetchMetrics = useCallback(
    async (isManual = false) => {
      if (!isManual && document.visibilityState !== "visible") return;
      try {
        if (isManual) setRefreshing(true);
        else setLoading((prev) => prev && metricsData.length === 0);

        const end = Date.now();
        const start = end - timeRange * 60 * 60 * 1000;
        const metrics = [
          "system.cpu.utilization",
          "system.memory.usage",
          "system.memory.utilization",
          "process.cpu.utilization",
          "process.memory.usage",
          "system.network.io",
          "http.throughput",
        ].join(",");

        const [res, sumRes, projectRes] = await Promise.all([
          fetch(
            `${apiBase}/api/observability/infrastructure/metrics?projectId=${projectId}&start=${start}&end=${end}&metrics=${metrics}&groupBy=${groupBy}`,
            { credentials: "include" }
          ),
          fetch(
            `${apiBase}/api/observability/infrastructure/summary?projectId=${projectId}&start=${start}&end=${end}`,
            { credentials: "include" }
          ),
          fetch(`${apiBase}/api/projects/${projectId}`, { credentials: "include" }),
        ]);

        if (res.ok) {
          const json = await res.json();
          setMetricsData(json.data || []);
        }
        if (sumRes.ok) {
          const sJson = await sumRes.json();
          setSummaryNodes(Array.isArray(sJson.nodes) ? sJson.nodes : []);
          setTotalHttpRequests(Number(sJson.totalHttpRequests || 0));
        }
        if (projectRes.ok) {
          setProject(await projectRes.json());
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiBase, projectId, timeRange, groupBy]
  );

  useEffect(() => {
    void fetchMetrics(true);
    const interval = setInterval(() => void fetchMetrics(false), 60000);
    return () => clearInterval(interval);
  }, [fetchMetrics]);

  const processChartData = useCallback(
    (metricName: string, transform?: (v: number) => number) => {
      const timeMap = new Map<string, any>();
      const groups = new Set<string>();

      for (const d of metricsData) {
        if (d.metric_name !== metricName) continue;
        const timeKey = d.time;
        const dateObj = parseChTimestamp(timeKey);
        if (!timeMap.has(timeKey)) {
          timeMap.set(timeKey, {
            time: timeKey,
            formattedTime:
              timeRange > 24
                ? dateObj.toLocaleDateString([], { month: "short", day: "numeric" }) +
                  " " +
                  dateObj.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                : dateObj.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            rawTime: dateObj.getTime(),
          });
        }

        const groupVal = d.group_val || "unknown";
        groups.add(groupVal);
        const rawVal = Number(d.avg_value || 0);
        timeMap.get(timeKey)[groupVal] = transform ? transform(rawVal) : rawVal;
      }

      const sortedData = Array.from(timeMap.values()).sort((a, b) => a.rawTime - b.rawTime);
      return { data: sortedData, groups: Array.from(groups) };
    },
    [metricsData, timeRange]
  );

  const hostCpuChart = useMemo(
    () => processChartData("system.cpu.utilization", (v) => Math.max(0, Math.min(100, v * 100))),
    [processChartData]
  );
  const procCpuChart = useMemo(
    () => processChartData("process.cpu.utilization", (v) => Math.max(0, v * 100)),
    [processChartData]
  );
  const hostMemBytesChart = useMemo(
    () => processChartData("system.memory.usage", (v) => v / (1024 * 1024)),
    [processChartData]
  );
  const hostMemPctChart = useMemo(
    () => processChartData("system.memory.utilization", (v) => Math.max(0, Math.min(100, v * 100))),
    [processChartData]
  );
  const procMemChart = useMemo(
    () => processChartData("process.memory.usage", (v) => v / (1024 * 1024)),
    [processChartData]
  );
  const httpChart = useMemo(() => processChartData("http.throughput"), [processChartData]);
  const netIoChart = useMemo(
    () => processChartData("system.network.io", (v) => v / (1024 * 1024)),
    [processChartData]
  );

  const kpis = useMemo(() => {
    const avgFromRaw = (metricName: string, multiplier: number) => {
      const rows = metricsData.filter(
        (d) => d.metric_name === metricName && Number.isFinite(Number(d.avg_value))
      );
      if (rows.length === 0) return 0;
      return rows.reduce((s, d) => s + Number(d.avg_value) * multiplier, 0) / rows.length;
    };

    const sumFromRaw = (metricName: string) =>
      metricsData
        .filter((d) => d.metric_name === metricName && Number.isFinite(Number(d.avg_value)))
        .reduce((s, d) => s + Number(d.avg_value), 0);

    const rawGroupCount = new Set(
      metricsData.map((d) => d.group_val).filter((v) => v && v !== "unknown")
    ).size || (metricsData.length > 0 ? 1 : 0);

    const activeNodes = summaryNodes.length > 0 ? summaryNodes.length : rawGroupCount;
    const latestNode = summaryNodes[0] || null;
    const avgCpu =
      summaryNodes.length > 0
        ? summaryNodes.reduce((s, n) => s + Number(n.avg_cpu_pct || 0), 0) / summaryNodes.length
        : Math.max(0, Math.min(100, avgFromRaw("system.cpu.utilization", 100)));
    const avgMemPct =
      summaryNodes.length > 0
        ? summaryNodes.reduce((s, n) => s + Number(n.mem_used_pct || 0), 0) / summaryNodes.length
        : Math.max(0, Math.min(100, avgFromRaw("system.memory.utilization", 100)));
    const avgMemGb =
      summaryNodes.length > 0
        ? summaryNodes.reduce((s, n) => s + Number(n.mem_used_gb || 0), 0) / summaryNodes.length
        : avgFromRaw("system.memory.usage", 1 / (1024 * 1024 * 1024));
    const avgProcRssMb =
      summaryNodes.length > 0
        ? summaryNodes.reduce((s, n) => s + Number(n.process_rss_mb || 0), 0) / summaryNodes.length
        : avgFromRaw("process.memory.usage", 1 / (1024 * 1024));
    const avgProcCpu =
      summaryNodes.length > 0
        ? summaryNodes.reduce((s, n) => s + Number(n.process_cpu_pct || 0), 0) / summaryNodes.length
        : Math.max(0, avgFromRaw("process.cpu.utilization", 100));
    const netErrors = summaryNodes.reduce((s, n) => s + Number(n.network_errors || 0), 0);
    const effectiveHttpRequests =
      totalHttpRequests > 0 ? totalHttpRequests : Math.round(sumFromRaw("http.throughput"));

    return {
      activeNodes,
      latestNode,
      avgCpu,
      avgMemPct,
      avgMemGb,
      avgProcRssMb,
      avgProcCpu,
      netErrors,
      totalHttpRequests: effectiveHttpRequests,
    };
  }, [summaryNodes, metricsData, totalHttpRequests]);

  const renderAreaChart = (
    chartInfo: { data: any[]; groups: string[] },
    unitLabel: string,
    colors: string[],
    gradPrefix: string,
    expanded: boolean = false
  ) => {
    const chartHeightClass = expanded ? "h-[340px]" : "h-[260px]";
    if (chartInfo.data.length === 0) {
      return (
        <div className={`flex ${chartHeightClass} items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] text-xs sm:text-sm text-zinc-500`}>
          No telemetry samples recorded in this window.
        </div>
      );
    }

    const visibleGroups = showAllReplicas
      ? chartInfo.groups
      : chartInfo.groups.slice(0, INITIAL_REPLICA_COUNT);
    const hiddenReplicaCount = Math.max(chartInfo.groups.length - INITIAL_REPLICA_COUNT, 0);

    return (
      <div className="w-full">
        <div className={chartHeightClass}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartInfo.data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                {visibleGroups.map((g, i) => (
                  <linearGradient key={g} id={`${gradPrefix}-${i}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={colors[i % colors.length]} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={colors[i % colors.length]} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
              <XAxis
                dataKey="formattedTime"
                stroke="#52525b"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: "#27272a" }}
                tick={{ fill: "#a1a1aa", fontSize: 11 }}
                tickMargin={10}
                minTickGap={65}
              />
              <YAxis
                orientation="right"
                stroke="#52525b"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tick={{ fill: "#a1a1aa", fontSize: 11 }}
                width={58}
                tickFormatter={(val) => {
                  const n = Number(val || 0);
                  if (unitLabel.trim() === "MB" && n >= 1024) return `${(n / 1024).toFixed(1)} GB`;
                  if (unitLabel.trim() === "%") return `${n.toFixed(n < 1 ? 2 : 0)}%`;
                  return `${Math.round(n)}${unitLabel}`;
                }}
              />
              <Tooltip
                formatter={(value: any, name: any) => {
                  const num = Number(value || 0);
                  if (unitLabel.trim() === "MB" && num >= 1024) {
                    return [`${(num / 1024).toFixed(2)} GB`, name];
                  }
                  return [`${num.toFixed(2)}${unitLabel}`, name];
                }}
                contentStyle={{
                  backgroundColor: "#121216",
                  borderColor: "#3f3f46",
                  borderRadius: "10px",
                  color: "#f4f4f5",
                  fontSize: "12px",
                }}
                itemStyle={{ color: "#e4e4e7", fontWeight: 500 }}
                labelStyle={{ color: "#a1a1aa", marginBottom: "4px", fontWeight: 600, fontSize: "11px" }}
              />
              {visibleGroups.map((group, i) => (
                <Area
                  key={group}
                  type="monotone"
                  dataKey={group}
                  stroke={colors[i % colors.length]}
                  fill={`url(#${gradPrefix}-${i})`}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0, fill: colors[i % colors.length] }}
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-zinc-800/80 pt-3">
          {visibleGroups.map((group, i) => (
            <div key={group} className="flex max-w-[220px] items-center gap-2" title={group}>
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: colors[i % colors.length] }}
              />
              <span className="truncate font-mono text-[11px] text-zinc-300">{group}</span>
            </div>
          ))}
          {hiddenReplicaCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAllReplicas(!showAllReplicas)}
              aria-expanded={showAllReplicas}
              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-zinc-600/80 bg-[#272730] px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-[#31313c] hover:text-white"
            >
              {showAllReplicas ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {showAllReplicas ? "Show fewer" : `Show ${hiddenReplicaCount} more`}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-full w-full bg-black text-zinc-100 p-4 sm:p-8 pb-24">
      <div className="w-full space-y-6">
        {project && !project.observability?.verified ? (
          <ObservabilitySetup project={project} onVerified={() => void fetchMetrics(true)} />
        ) : (
          <>
            {/* HEADER & TOOLBAR */}
            <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
                  Runtime &amp; Hardware
                </span>
                <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-3 mt-1.5">
                  <span className="w-9 h-9 rounded-lg bg-[#18181b] border border-zinc-700/80 flex items-center justify-center shrink-0">
                    <Server className="h-4 w-4 text-zinc-100" />
                  </span>
                  Infrastructure Metrics
                </h1>
                <p className="text-zinc-400 text-sm mt-1.5 max-w-2xl">
                  High-resolution host CPU, memory, process RSS, network I/O, and live container/pod inventory.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 bg-[#18181d] border border-zinc-700/80 rounded-xl p-1.5 self-start lg:self-auto">
                <button
                  onClick={() => void fetchMetrics(true)}
                  disabled={refreshing}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 text-xs font-medium text-zinc-200 transition-colors"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-indigo-400" : "text-zinc-400"}`} />
                  Refresh
                </button>

                {/* Group By */}
                <div className="relative">
                  <button
                    onClick={() => {
                      setIsGroupDropdownOpen(!isGroupDropdownOpen);
                      setIsTimeDropdownOpen(false);
                    }}
                    className="flex items-center gap-2 h-9 bg-[#272730] border border-zinc-600/80 rounded-lg px-3 text-xs text-zinc-100 font-medium hover:bg-[#31313c] transition-colors"
                  >
                    <Filter className="h-3.5 w-3.5 text-zinc-400" />
                    {groupBy === "k8s_pod_name"
                      ? "Group by Pod"
                      : groupBy === "host_name"
                        ? "Group by Host"
                        : groupBy === "container_name"
                          ? "Group by Container"
                          : "Group by Namespace"}
                    <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                  </button>

                  {isGroupDropdownOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setIsGroupDropdownOpen(false)} />
                      <div className="absolute right-0 mt-1.5 w-48 bg-[#1c1c22] border border-zinc-700 rounded-xl shadow-2xl overflow-hidden z-50 py-1">
                        {[
                          { value: "k8s_pod_name", label: "Group by Pod" },
                          { value: "host_name", label: "Group by Host" },
                          { value: "container_name", label: "Group by Container" },
                          { value: "k8s_namespace_name", label: "Group by Namespace" },
                        ].map((option) => (
                          <button
                            key={option.value}
                            onClick={() => {
                              setGroupBy(option.value);
                              setIsGroupDropdownOpen(false);
                            }}
                            className={`block w-full text-left px-3.5 py-2 text-xs transition-colors ${
                              groupBy === option.value
                                ? "bg-[#2c2c36] text-white font-semibold"
                                : "text-zinc-300 hover:bg-[#272730] hover:text-white"
                            }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Time Range */}
                <div className="relative">
                  <button
                    onClick={() => {
                      setIsTimeDropdownOpen(!isTimeDropdownOpen);
                      setIsGroupDropdownOpen(false);
                    }}
                    className="flex items-center gap-2 h-9 bg-[#272730] border border-zinc-600/80 rounded-lg px-3 text-xs text-zinc-100 font-medium hover:bg-[#31313c] transition-colors"
                  >
                    <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                    {timeRange === 1
                      ? "Last 1 Hour"
                      : timeRange === 6
                        ? "Last 6 Hours"
                        : timeRange === 24
                          ? "Last 24 Hours"
                          : "Last 7 Days"}
                    <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                  </button>

                  {isTimeDropdownOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setIsTimeDropdownOpen(false)} />
                      <div className="absolute right-0 mt-1.5 w-40 bg-[#1c1c22] border border-zinc-700 rounded-xl shadow-2xl overflow-hidden z-50 py-1">
                        {[
                          { value: 1, label: "Last 1 Hour" },
                          { value: 6, label: "Last 6 Hours" },
                          { value: 24, label: "Last 24 Hours" },
                          { value: 168, label: "Last 7 Days" },
                        ].map((option) => (
                          <button
                            key={option.value}
                            onClick={() => {
                              setTimeRange(Number(option.value));
                              setIsTimeDropdownOpen(false);
                            }}
                            className={`block w-full text-left px-3.5 py-2 text-xs transition-colors ${
                              timeRange === option.value
                                ? "bg-[#2c2c36] text-white font-semibold"
                                : "text-zinc-300 hover:bg-[#272730] hover:text-white"
                            }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </header>

            {loading && metricsData.length === 0 ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-28 rounded-2xl border border-zinc-700/80 bg-[#18181d] animate-pulse" />
                  ))}
                </div>
                <div className="h-80 rounded-2xl border border-zinc-700/80 bg-[#18181d] animate-pulse" />
                <div className="h-80 rounded-2xl border border-zinc-700/80 bg-[#18181d] animate-pulse" />
              </div>
            ) : isFrontendOnly && metricsData.length === 0 && summaryNodes.length === 0 ? (
              <div className="rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden">
                <div className="px-6 py-4 bg-[#21212a] border-b border-zinc-700/75 flex items-center gap-2.5">
                  <Globe className="h-4 w-4 text-sky-400" />
                  <span className="text-sm font-semibold text-white">
                    Static Frontend SPA ({project?.configuration?.frontendPlatform || "Browser"})
                  </span>
                </div>
                <div className="p-6 sm:p-8 bg-[#141418] flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="space-y-2 max-w-2xl">
                    <h2 className="text-lg font-bold text-white">No Server Container Infrastructure</h2>
                    <p className="text-sm text-zinc-400 leading-relaxed">
                      This project is a client-side SPA served directly as static assets (<code className="text-zinc-200">backendPlatform: none</code>), so persistent server CPU/memory containers do not apply.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5 shrink-0">
                    <Link
                      href={`/dashboard/observability/rum/${projectId}`}
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
                    >
                      Open Frontend RUM
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      href={`/dashboard/observability/sessions/${projectId}`}
                      className="inline-flex items-center gap-2 rounded-lg border border-zinc-600/80 bg-[#272730] px-4 py-2 text-xs font-medium text-zinc-100 hover:bg-[#31313c] transition-colors"
                    >
                      Session Replays
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* TOP KPI SUMMARY STRIP */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-2xl border border-zinc-700/80 bg-[#18181d] p-5">
                    <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
                      <span>Active Host CPU</span>
                      <Cpu className="h-4 w-4 text-rose-400" />
                    </div>
                    <p className="text-3xl font-bold text-white tabular-nums">
                      {kpis.avgCpu.toFixed(1)}%
                    </p>
                    <p className="text-xs text-zinc-400 mt-1">
                      Process CPU avg: <span className="font-mono text-zinc-200">{kpis.avgProcCpu.toFixed(2)}%</span>
                    </p>
                  </div>

                  <div className="rounded-2xl border border-zinc-700/80 bg-[#18181d] p-5">
                    <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
                      <span>Host Memory Used</span>
                      <HardDrive className="h-4 w-4 text-cyan-400" />
                    </div>
                    <p className="text-3xl font-bold text-white tabular-nums">
                      {kpis.avgMemGb > 0 ? `${kpis.avgMemGb.toFixed(1)} GB` : "—"}
                    </p>
                    <p className="text-xs text-zinc-400 mt-1">
                      Utilization: <span className="font-mono text-cyan-400">{kpis.avgMemPct.toFixed(1)}%</span>
                    </p>
                  </div>

                  <div className="rounded-2xl border border-zinc-700/80 bg-[#18181d] p-5">
                    <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
                      <span>App Process RSS</span>
                      <Terminal className="h-4 w-4 text-emerald-400" />
                    </div>
                    <p className="text-3xl font-bold text-emerald-400 tabular-nums">
                      {kpis.avgProcRssMb > 0 ? `${kpis.avgProcRssMb.toFixed(0)} MB` : "—"}
                    </p>
                    <p className="text-xs text-zinc-400 mt-1 truncate">
                      {kpis.latestNode?.runtime_name
                        ? `${kpis.latestNode.runtime_name} v${kpis.latestNode.runtime_version || ""}`
                        : "Runtime telemetry"}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-zinc-700/80 bg-[#18181d] p-5">
                    <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
                      <span>Pods &amp; Traffic</span>
                      <Network className="h-4 w-4 text-indigo-400" />
                    </div>
                    <p className="text-3xl font-bold text-white tabular-nums">{kpis.activeNodes}</p>
                    <p className="text-xs text-zinc-400 mt-1">
                      <span className="font-mono text-zinc-200">{kpis.totalHttpRequests.toLocaleString()}</span> HTTP reqs ·{" "}
                      <span className={kpis.netErrors > 0 ? "text-rose-400 font-mono" : "text-emerald-400 font-mono"}>
                        {kpis.netErrors} net errs
                      </span>
                    </p>
                  </div>
                </div>

                {/* CHARTS GRID */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  {/* CPU UTILIZATION BOX */}
                  <div className={`rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden ${upperExpanded ? "xl:col-span-2" : ""}`}>
                    <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Cpu className="h-4 w-4 text-rose-400" />
                        <div>
                          <h2 className="text-sm sm:text-base font-semibold text-white">
                            {cpuChartMode === "host" ? "Active Host CPU Utilization" : "Process CPU Utilization"}
                          </h2>
                          <p className="text-xs text-zinc-400">
                            {cpuChartMode === "host"
                              ? "Non-idle CPU usage across user & system states"
                              : "Application process CPU utilization (%)"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex bg-[#121216] border border-zinc-700/80 rounded-lg p-0.5 text-xs">
                          <button
                            onClick={() => setCpuChartMode("host")}
                            className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                              cpuChartMode === "host" ? "bg-[#272730] text-white" : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            Host
                          </button>
                          <button
                            onClick={() => setCpuChartMode("process")}
                            className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                              cpuChartMode === "process" ? "bg-[#272730] text-white" : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            Process
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setUpperExpanded((prev) => !prev)}
                          title={upperExpanded ? "Restore upper charts width" : "Expand upper charts to full width"}
                          className="h-8 w-8 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
                        >
                          {upperExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div className="p-5 bg-[#141418]">
                      {renderAreaChart(
                        cpuChartMode === "host" ? hostCpuChart : procCpuChart,
                        "%",
                        CPU_COLORS,
                        "infraCpu",
                        upperExpanded
                      )}
                    </div>
                  </div>

                  {/* MEMORY USAGE / UTILIZATION BOX */}
                  <div className={`rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden ${upperExpanded ? "xl:col-span-2" : ""}`}>
                    <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <HardDrive className="h-4 w-4 text-cyan-400" />
                        <div>
                          <h2 className="text-sm sm:text-base font-semibold text-white">
                            {memChartMode === "bytes" ? "Host Memory Used" : "Host Memory Utilization (%)"}
                          </h2>
                          <p className="text-xs text-zinc-400">
                            Active allocated memory (excluding free pages)
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex bg-[#121216] border border-zinc-700/80 rounded-lg p-0.5 text-xs">
                          <button
                            onClick={() => setMemChartMode("bytes")}
                            className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                              memChartMode === "bytes" ? "bg-[#272730] text-white" : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            GB / MB
                          </button>
                          <button
                            onClick={() => setMemChartMode("percent")}
                            className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                              memChartMode === "percent" ? "bg-[#272730] text-white" : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            %
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setUpperExpanded((prev) => !prev)}
                          title={upperExpanded ? "Restore upper charts width" : "Expand upper charts to full width"}
                          className="h-8 w-8 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
                        >
                          {upperExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div className="p-5 bg-[#141418]">
                      {renderAreaChart(
                        memChartMode === "bytes" ? hostMemBytesChart : hostMemPctChart,
                        memChartMode === "bytes" ? " MB" : "%",
                        MEM_COLORS,
                        "infraMem",
                        upperExpanded
                      )}
                    </div>
                  </div>

                  {/* PROCESS RSS MEMORY BOX */}
                  <div className={`rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden ${lowerExpanded ? "xl:col-span-2" : ""}`}>
                    <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Terminal className="h-4 w-4 text-emerald-400" />
                        <div>
                          <h2 className="text-sm sm:text-base font-semibold text-white">Process Memory RSS (MB)</h2>
                          <p className="text-xs text-zinc-400">Resident set memory consumed by the application process</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-md bg-[#272730] border border-zinc-600/80 text-[11px] font-mono text-zinc-300">
                          {kpis.avgProcRssMb > 0 ? `${kpis.avgProcRssMb.toFixed(0)} MB avg` : "process.memory"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setLowerExpanded((prev) => !prev)}
                          title={lowerExpanded ? "Restore lower charts width" : "Expand lower charts to full width"}
                          className="h-8 w-8 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
                        >
                          {lowerExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div className="p-5 bg-[#141418]">
                      {renderAreaChart(procMemChart, " MB", PROC_COLORS, "infraProcMem", lowerExpanded)}
                    </div>
                  </div>

                  {/* HTTP THROUGHPUT & NETWORK I/O BOX */}
                  <div className={`rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden ${lowerExpanded ? "xl:col-span-2" : ""}`}>
                    <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Activity className="h-4 w-4 text-indigo-400" />
                        <div>
                          <h2 className="text-sm sm:text-base font-semibold text-white">
                            {netChartMode === "http" ? "HTTP Request Throughput" : "Network I/O Volume (MB)"}
                          </h2>
                          <p className="text-xs text-zinc-400">
                            {netChartMode === "http"
                              ? "Incoming/outgoing HTTP requests per bucket"
                              : "Cumulative network bytes observed across interfaces"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex bg-[#121216] border border-zinc-700/80 rounded-lg p-0.5 text-xs">
                          <button
                            onClick={() => setNetChartMode("http")}
                            className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                              netChartMode === "http" ? "bg-[#272730] text-white" : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            HTTP Reqs
                          </button>
                          <button
                            onClick={() => setNetChartMode("io")}
                            className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                              netChartMode === "io" ? "bg-[#272730] text-white" : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            Net I/O
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setLowerExpanded((prev) => !prev)}
                          title={lowerExpanded ? "Restore lower charts width" : "Expand lower charts to full width"}
                          className="h-8 w-8 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
                        >
                          {lowerExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div className="p-5 bg-[#141418]">
                      {renderAreaChart(
                        netChartMode === "http" ? httpChart : netIoChart,
                        netChartMode === "http" ? " reqs" : " MB",
                        NET_COLORS,
                        "infraNet",
                        lowerExpanded
                      )}
                    </div>
                  </div>
                </div>

                {/* REPLICA / POD INVENTORY TABLE */}
                <div className="rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden">
                  <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm sm:text-base font-semibold text-white">Active Replicas &amp; Hosts</h2>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Per-pod CPU, memory, runtime version, and network stats in this window
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-md bg-[#272730] border border-zinc-600/80 text-[11px] font-mono text-zinc-300">
                      {summaryNodes.length} replicas
                    </span>
                  </div>

                  {summaryNodes.length === 0 ? (
                    <div className="p-10 text-center text-sm text-zinc-500 bg-[#141418]">
                      No pod or host replicas detected in this time range.
                    </div>
                  ) : (
                    <div className="overflow-x-auto bg-[#141418]">
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="bg-[#1b1b22] border-b border-zinc-700/75 text-zinc-300 text-[11px] uppercase tracking-wider">
                          <tr>
                            <th className="px-5 py-3.5 font-semibold">Pod / Host</th>
                            <th className="px-4 py-3.5 font-semibold">Service &amp; Runtime</th>
                            <th className="px-4 py-3.5 font-semibold text-right">Host CPU</th>
                            <th className="px-4 py-3.5 font-semibold text-right">Process RSS</th>
                            <th className="px-4 py-3.5 font-semibold text-right">Host Memory</th>
                            <th className="px-5 py-3.5 font-semibold text-right">Last Seen</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/80">
                          {summaryNodes.map((n) => {
                            const lastSeen = parseChTimestamp(n.last_seen);
                            const isRecent = Date.now() - lastSeen.getTime() < 15 * 60 * 1000;
                            return (
                              <tr key={n.node_id} className="hover:bg-[#1f1f27] transition-colors">
                                <td className="px-5 py-3.5 font-mono text-xs text-zinc-100">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`h-2 w-2 rounded-full shrink-0 ${
                                        isRecent ? "bg-emerald-400" : "bg-zinc-500"
                                      }`}
                                    />
                                    <span className="truncate max-w-[260px]" title={n.node_id}>
                                      {n.node_id}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-xs text-zinc-300">
                                  <span className="font-medium text-white">{n.service_name || "service"}</span>
                                  <span className="text-zinc-500 ml-2 font-mono">
                                    {n.runtime_name ? `${n.runtime_name} ${n.runtime_version || ""}` : ""}
                                    {n.host_arch ? ` · ${n.host_arch}` : ""}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-zinc-200 tabular-nums">
                                  {Number(n.avg_cpu_pct || 0).toFixed(1)}%
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-emerald-400 tabular-nums">
                                  {Number(n.process_rss_mb || 0) > 0
                                    ? `${Number(n.process_rss_mb).toFixed(1)} MB`
                                    : "—"}
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-cyan-300 tabular-nums">
                                  {Number(n.mem_used_gb || 0) > 0
                                    ? `${Number(n.mem_used_gb).toFixed(2)} GB (${Number(n.mem_used_pct || 0).toFixed(0)}%)`
                                    : "—"}
                                </td>
                                <td className="px-5 py-3.5 text-right font-mono text-xs text-zinc-400 tabular-nums">
                                  {lastSeen.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
