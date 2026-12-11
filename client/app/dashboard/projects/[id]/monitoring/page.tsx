"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useParams } from "next/navigation";
import {
  Loader2,
  Activity,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  GitPullRequest,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Square,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { Uptime3DLine } from "@/components/dashboard/Uptime3DLine";

const TIME_RANGE_OPTIONS = [
  { value: "1h", label: "Last 1 Hour" },
  { value: "6h", label: "Last 6 Hours" },
  { value: "12h", label: "Last 12 Hours" },
  { value: "24h", label: "Last 24 Hours" },
  { value: "7d", label: "Last 7 Days" },
  { value: "15d", label: "Last 15 Days" },
  { value: "30d", label: "Last 30 Days" },
] as const;

interface MonitorDoc {
  _id: string;
  name: string;
  type: "frontend" | "backend";
  url: string;
  healthPath?: string;
  status: "online" | "offline" | "degraded" | "paused" | "stopped" | "unknown";
  isEnabled: boolean;
  manuallyDisabled?: boolean;
  lastCheckedAt?: string | null;
  lastResponseTimeMs?: number | null;
  uptimePercentage?: number;
}

interface ServiceSummary {
  totalChecks?: number;
  onlineChecks?: number;
  degradedChecks?: number;
  offlineChecks?: number;
  uptimePercentage?: number;
  healthyPercentage?: number;
  averageResponseTimeMs?: number | null;
  lastCheckedAt?: string | null;
}

interface MonitorCheckItem {
  _id: string;
  checkedAt: string;
  status: "online" | "offline" | "degraded";
  responseTimeMs?: number | null;
  statusCode?: number | null;
  errorMessage?: string | null;
  monitorId?: {
    _id?: string;
    name?: string;
    type?: "frontend" | "backend";
  };
  aiAnalysis?: {
    summary?: string;
    likelyCause?: string;
    suggestedFix?: string;
    canAutoFix?: boolean;
    fix_pr_url?: string;
  };
}

interface MonitorSummary {
  timeRange?: string;
  rangeLabel?: string;
  frontend?: ServiceSummary;
  backend?: ServiceSummary;
  frontendUptime?: number;
  backendUptime?: number;
  deployedUrls?: {
    frontendUrl?: string | null;
    backendUrl?: string | null;
  };
  monitors?: MonitorDoc[];
  recentChecks?: MonitorCheckItem[];
  pagination?: {
    page: number;
    limit: number;
    totalChecks: number;
    totalPages: number;
    hasPreviousPage: boolean;
    hasNextPage: boolean;
  };
}

interface HistoryPoint {
  _id?: string;
  status: "online" | "offline" | "degraded" | "unknown";
  checkedAt: string;
  responseTimeMs?: number;
}

export default function MonitoringPage() {
  const params = useParams();
  const projectId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<MonitorSummary | null>(null);
  const [history, setHistory] = useState<{ frontend: HistoryPoint[]; backend: HistoryPoint[] }>({
    frontend: [],
    backend: [],
  });
  const [timeRange, setTimeRange] = useState("24h");
  const [checksPage, setChecksPage] = useState(1);
  const [checksPagination, setChecksPagination] = useState({
    page: 1,
    limit: 20,
    totalChecks: 0,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  });
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const hasLoadedRef = useRef(false);

  const [analyzingCheckId, setAnalyzingCheckId] = useState<string | null>(null);
  const [fixingCheckId, setFixingCheckId] = useState<string | null>(null);
  const [expandedCheckId, setExpandedCheckId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const selectedRangeLabel =
    TIME_RANGE_OPTIONS.find((option) => option.value === timeRange)?.label || "Last 24 Hours";

  const fetchData = useCallback(async () => {
    try {
      if (!hasLoadedRef.current) setLoading(true);
      const [summaryRes, historyRes] = await Promise.all([
        fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/api/projects/${projectId}/monitor-summary?timeRange=${timeRange}&page=${checksPage}&limit=20`,
          { credentials: "include" }
        ),
        fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/api/projects/${projectId}/monitor-checks/history?timeRange=${timeRange}`,
          { credentials: "include" }
        ),
      ]);

      if (summaryRes.ok) {
        const data = await summaryRes.json();
        setSummary(data.summary);
        setChecksPagination(data.summary.pagination);
      }
      if (historyRes.ok) {
        const data = await historyRes.json();
        setHistory(data.history);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      hasLoadedRef.current = true;
    }
  }, [projectId, timeRange, checksPage]);

  useEffect(() => {
    const initialLoad = setTimeout(() => void fetchData(), 0);
    const interval = setInterval(() => void fetchData(), 15000);
    return () => {
      clearTimeout(initialLoad);
      clearInterval(interval);
    };
  }, [fetchData]);

  const runProjectAction = async (
    actionKey: string,
    endpoint: string,
    method: "POST" | "PATCH",
    successNote: string
  ) => {
    try {
      setActionBusy(actionKey);
      setActionMessage(null);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}${endpoint}`, {
        method,
        credentials: "include",
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setActionMessage(errData.error || errData.message || "Action failed");
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (data?.result?.message) {
        setActionMessage(data.result.message);
      } else {
        setActionMessage(successNote);
      }
      await fetchData();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Network error");
    } finally {
      setActionBusy(null);
    }
  };

  const handleAnalyze = async (check: MonitorCheckItem) => {
    try {
      setAnalyzingCheckId(check._id);
      setExpandedCheckId(check._id);
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/projects/${projectId}/monitor-checks/${check._id}/analyze`,
        { method: "POST", credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setSummary((prev) =>
          prev
            ? {
                ...prev,
                recentChecks: (prev.recentChecks || []).map((c) =>
                  c._id === check._id ? { ...c, aiAnalysis: data.aiAnalysis } : c
                ),
              }
            : prev
        );
      }
    } catch (err) {
      console.error(err);
    } finally {
      setAnalyzingCheckId(null);
    }
  };

  const handleFix = async (check: MonitorCheckItem) => {
    try {
      setFixingCheckId(check._id);
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/projects/${projectId}/monitor-checks/${check._id}/create-pr`,
        { method: "POST", credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setSummary((prev) =>
          prev
            ? {
                ...prev,
                recentChecks: (prev.recentChecks || []).map((c) =>
                  c._id === check._id
                    ? { ...c, aiAnalysis: { ...c.aiAnalysis, fix_pr_url: data.pr_url } }
                    : c
                ),
              }
            : prev
        );
      } else {
        const errData = await res.json().catch(() => ({ error: "Unknown error" }));
        alert(`Auto-Fix Error: ${errData.error}`);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setFixingCheckId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-black">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  const monitors = summary?.monitors || [];
  const frontendMonitor = monitors.find((m) => m.type === "frontend") || null;
  const backendMonitor = monitors.find((m) => m.type === "backend") || null;
  const hasAnyMonitors = monitors.length > 0;
  const anyEnabled = monitors.some((m) => m.isEnabled);
  const anyPausedOrStopped = monitors.some((m) => !m.isEnabled);
  const allStopped = hasAnyMonitors && monitors.every((m) => m.status === "stopped");

  const getBadgeStyle = (monitor: MonitorDoc | null, totalChecks = 0) => {
    if (!monitor) return { label: "NOT DEPLOYED", cls: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20" };
    if (monitor.status === "paused") return { label: "PAUSED", cls: "bg-amber-500/10 text-amber-400 border-amber-500/20" };
    if (monitor.status === "stopped") return { label: "STOPPED", cls: "bg-red-500/10 text-red-400 border-red-500/20" };
    if (monitor.status === "offline") return { label: "OFFLINE", cls: "bg-red-500/10 text-red-400 border-red-500/20" };
    if (monitor.status === "degraded") return { label: "DEGRADED", cls: "bg-amber-500/10 text-amber-400 border-amber-500/20" };
    if (monitor.status === "online" || totalChecks > 0)
      return { label: "MONITORED (30M)", cls: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" };
    return { label: "CHECKING", cls: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20" };
  };

  const renderServiceCard = (
    type: "frontend" | "backend",
    monitor: MonitorDoc,
    stats: ServiceSummary | undefined,
    fallbackUptime: number | undefined,
    series: HistoryPoint[]
  ) => {
    const isFrontend = type === "frontend";
    const badge = getBadgeStyle(monitor, stats?.totalChecks ?? 0);
    const fullTargetUrl =
      monitor.healthPath && monitor.healthPath !== "/"
        ? `${monitor.url.replace(/\/$/, "")}${monitor.healthPath}`
        : monitor.url;

    return (
      <div
        key={monitor._id}
        className="rounded-xl border border-zinc-800/60 bg-gradient-to-b from-zinc-800/40 to-zinc-900/80 backdrop-blur-xl p-5 shadow-xl relative overflow-hidden group"
      >
        <div
          className={`absolute top-0 right-0 w-32 h-32 ${
            isFrontend
              ? "bg-emerald-500/5 group-hover:bg-emerald-500/10"
              : "bg-blue-500/5 group-hover:bg-blue-500/10"
          } rounded-full blur-3xl -mr-10 -mt-10 transition-all duration-700`}
        ></div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 relative z-10">
          <h3 className="text-zinc-400 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
            {isFrontend ? "Frontend Availability" : "Backend Availability"}
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
              {badge.label}
            </span>
          </h3>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() =>
                void runProjectAction(
                  `check-${monitor._id}`,
                  `/api/monitors/${monitor._id}/check-now`,
                  "POST",
                  `${isFrontend ? "Frontend" : "Backend"} check completed.`
                )
              }
              disabled={actionBusy !== null}
              title="Run health check now"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-zinc-900 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 disabled:opacity-50 transition-colors"
            >
              {actionBusy === `check-${monitor._id}` ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              Check
            </button>
            {monitor.isEnabled ? (
              <button
                onClick={() =>
                  void runProjectAction(
                    `pause-${monitor._id}`,
                    `/api/monitors/${monitor._id}/pause`,
                    "PATCH",
                    `${isFrontend ? "Frontend" : "Backend"} monitor paused.`
                  )
                }
                disabled={actionBusy !== null}
                title="Pause 30m checks"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-amber-500/10 border border-amber-500/30 text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 transition-colors"
              >
                {actionBusy === `pause-${monitor._id}` ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Pause className="h-3 w-3" />
                )}
                Pause
              </button>
            ) : (
              <button
                onClick={() =>
                  void runProjectAction(
                    `resume-${monitor._id}`,
                    `/api/monitors/${monitor._id}/resume`,
                    "PATCH",
                    `${isFrontend ? "Frontend" : "Backend"} monitor resumed & checked.`
                  )
                }
                disabled={actionBusy !== null}
                title="Resume 30m checks"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 transition-colors"
              >
                {actionBusy === `resume-${monitor._id}` ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Play className="h-3 w-3" />
                )}
                Resume
              </button>
            )}
            {monitor.status !== "stopped" && (
              <button
                onClick={() =>
                  void runProjectAction(
                    `stop-${monitor._id}`,
                    `/api/monitors/${monitor._id}/stop`,
                    "PATCH",
                    `${isFrontend ? "Frontend" : "Backend"} monitor stopped.`
                  )
                }
                disabled={actionBusy !== null}
                title="Stop monitoring"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-red-500/10 border border-red-500/30 text-red-300 hover:bg-red-500/20 disabled:opacity-50 transition-colors"
              >
                {actionBusy === `stop-${monitor._id}` ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Square className="h-3 w-3" />
                )}
                Stop
              </button>
            )}
          </div>
        </div>

        <a
          href={monitor.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white mb-4 relative z-10 truncate max-w-full"
        >
          <span className="truncate">{fullTargetUrl}</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>

        <div className="flex items-baseline gap-2 mb-6 relative z-10">
          <span className="text-4xl font-black text-white tracking-tight">
            {(stats?.uptimePercentage ?? fallbackUptime ?? 0).toFixed(2)}%
          </span>
        </div>
        <div className="mb-5 grid grid-cols-3 gap-2 border-y border-zinc-800/80 py-3 text-[11px] relative z-10">
          <div>
            <p className="text-zinc-500">Checks</p>
            <p className="mt-0.5 font-semibold text-zinc-200">{stats?.totalChecks ?? 0}</p>
          </div>
          <div>
            <p className="text-zinc-500">Healthy</p>
            <p className="mt-0.5 font-semibold text-emerald-400">
              {(stats?.healthyPercentage ?? 0).toFixed(1)}%
            </p>
          </div>
          <div>
            <p className="text-zinc-500">Avg response</p>
            <p className="mt-0.5 font-semibold text-zinc-200">
              {stats?.averageResponseTimeMs ? `${stats.averageResponseTimeMs}ms` : "—"}
            </p>
          </div>
        </div>
        <div className="relative z-10">
          <Uptime3DLine data={series} />
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-black px-6 py-8 lg:px-10">
      <div className="mx-auto w-full max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-4 border-b border-zinc-800 pb-8 md:flex-row md:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <h1 className="text-2xl font-bold text-white flex items-center gap-3">
                <Activity className="h-6 w-6 text-indigo-400" />
                Monitoring Dashboard
              </h1>
              <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                Auto-check every 30m
              </span>
            </div>
            <p className="text-zinc-400 text-sm md:text-base max-w-xl">
              Real-time uptime tracking, performance metrics, and automated AI health checks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!hasAnyMonitors || allStopped ? (
              <button
                onClick={() =>
                  void runProjectAction(
                    "project-start",
                    `/api/projects/${projectId}/monitors/start`,
                    "POST",
                    "Monitoring started and initial check completed."
                  )
                }
                disabled={actionBusy !== null}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50 transition-colors"
              >
                {actionBusy === "project-start" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Start Monitoring
              </button>
            ) : (
              <>
                {anyEnabled && (
                  <button
                    onClick={() =>
                      void runProjectAction(
                        "project-check",
                        `/api/projects/${projectId}/monitors/check-now`,
                        "POST",
                        "Immediate health check completed."
                      )
                    }
                    disabled={actionBusy !== null}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 text-zinc-200 text-sm font-medium disabled:opacity-50 transition-colors"
                  >
                    {actionBusy === "project-check" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    Check Now
                  </button>
                )}
                {anyEnabled && (
                  <button
                    onClick={() =>
                      void runProjectAction(
                        "project-pause",
                        `/api/projects/${projectId}/monitors/pause`,
                        "PATCH",
                        "Project monitoring paused."
                      )
                    }
                    disabled={actionBusy !== null}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-300 text-sm font-medium disabled:opacity-50 transition-colors"
                  >
                    {actionBusy === "project-pause" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Pause className="h-4 w-4" />
                    )}
                    Pause
                  </button>
                )}
                {anyPausedOrStopped && (
                  <button
                    onClick={() =>
                      void runProjectAction(
                        "project-resume",
                        `/api/projects/${projectId}/monitors/resume`,
                        "PATCH",
                        "Project monitoring resumed & checked."
                      )
                    }
                    disabled={actionBusy !== null}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 text-emerald-300 text-sm font-medium disabled:opacity-50 transition-colors"
                  >
                    {actionBusy === "project-resume" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    Resume
                  </button>
                )}
                {!allStopped && (
                  <button
                    onClick={() =>
                      void runProjectAction(
                        "project-stop",
                        `/api/projects/${projectId}/monitors/stop`,
                        "PATCH",
                        "Project monitoring stopped."
                      )
                    }
                    disabled={actionBusy !== null}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 text-red-300 text-sm font-medium disabled:opacity-50 transition-colors"
                  >
                    {actionBusy === "project-stop" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                    Stop
                  </button>
                )}
              </>
            )}

            <div className="relative">
              <button
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 shadow-xl text-sm text-zinc-300 font-medium hover:text-white hover:border-zinc-700 transition-colors"
              >
                <Calendar className="h-4 w-4 text-zinc-500" />
                {selectedRangeLabel}
              </button>

              {isDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsDropdownOpen(false)}></div>
                  <div className="absolute right-0 mt-2 w-44 bg-zinc-900 border border-zinc-800 rounded-lg shadow-2xl overflow-hidden z-50 py-1">
                    {TIME_RANGE_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        onClick={() => {
                          setTimeRange(option.value);
                          setChecksPage(1);
                          setIsDropdownOpen(false);
                        }}
                        className={`block w-full text-left px-4 py-2 text-sm transition-colors ${
                          timeRange === option.value
                            ? "bg-indigo-500/10 text-indigo-400 font-medium"
                            : "text-zinc-400 hover:bg-zinc-800 hover:text-white"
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
        </div>

        {actionMessage && (
          <div className="mb-6 px-4 py-2.5 rounded-lg border border-zinc-800 bg-zinc-900/70 text-xs text-zinc-300 flex items-center justify-between">
            <span>{actionMessage}</span>
            <button onClick={() => setActionMessage(null)} className="text-zinc-500 hover:text-white ml-4">
              Dismiss
            </button>
          </div>
        )}

        {/* Uptime Overview — adapts automatically to frontend-only, backend-only, or both */}
        {!hasAnyMonitors ? (
          <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-10 text-center mb-8">
            <Activity className="h-10 w-10 text-zinc-600 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-white mb-1">No Deployed Services Monitored Yet</h3>
            <p className="text-sm text-zinc-400 max-w-lg mx-auto mb-4">
              New deployments start monitoring by default. For previously deployed projects, click Check Now &amp; Start Monitoring to run the first check and register the deployed URL(s) with the Go Engine / Node checker (every 30m).
            </p>
            {(summary?.deployedUrls?.frontendUrl || summary?.deployedUrls?.backendUrl) && (
              <div className="mb-5 flex flex-wrap justify-center gap-2 text-xs text-zinc-300">
                {summary.deployedUrls.frontendUrl && (
                  <span className="px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800">
                    Frontend: {summary.deployedUrls.frontendUrl}
                  </span>
                )}
                {summary.deployedUrls.backendUrl && (
                  <span className="px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800">
                    Backend: {summary.deployedUrls.backendUrl}
                  </span>
                )}
              </div>
            )}
            <button
              onClick={() =>
                void runProjectAction(
                  "empty-start",
                  `/api/projects/${projectId}/monitors/check-now`,
                  "POST",
                  "Monitoring started, initial check completed, and URL synced to Uptime Engine."
                )
              }
              disabled={actionBusy !== null}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50 transition-colors"
            >
              {actionBusy === "empty-start" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Check Now &amp; Start Monitoring
            </button>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 ${
              frontendMonitor && backendMonitor ? "md:grid-cols-2" : ""
            } gap-6 mb-8`}
          >
            {frontendMonitor &&
              renderServiceCard(
                "frontend",
                frontendMonitor,
                summary?.frontend,
                summary?.frontendUptime,
                history.frontend
              )}
            {backendMonitor &&
              renderServiceCard(
                "backend",
                backendMonitor,
                summary?.backend,
                summary?.backendUptime,
                history.backend
              )}
          </div>
        )}

        {/* Recent Checks */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden">
          <div className="border-b border-zinc-800 bg-black/40 px-6 py-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Clock className="h-4 w-4" /> Checks in {summary?.rangeLabel || "the selected period"}
            </h3>
            <p className="mt-1 text-xs text-zinc-500">
              Showing 20 checks per page from {checksPagination.totalChecks} checks in this range.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-zinc-400">
              <thead className="bg-zinc-900 text-xs uppercase text-zinc-500">
                <tr>
                  <th className="px-6 py-3">Time</th>
                  <th className="px-6 py-3">Service</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Response</th>
                  <th className="px-6 py-3">Error</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800 bg-black/20">
                {summary?.recentChecks && summary.recentChecks.length > 0 ? (
                  summary.recentChecks.map((check, i) => (
                    <React.Fragment key={check._id || i}>
                      <tr className="hover:bg-zinc-800/30 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          {new Date(check.checkedAt).toLocaleString()}
                        </td>
                        <td className="px-6 py-4 capitalize font-medium text-zinc-300">
                          {check.monitorId?.type || "Unknown"}
                        </td>
                        <td className="px-6 py-4">
                          {check.status === "online" ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                              <CheckCircle2 className="h-3 w-3" /> Online
                            </span>
                          ) : check.status === "degraded" ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">
                              <AlertCircle className="h-3 w-3" /> Degraded
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20">
                              <XCircle className="h-3 w-3" /> Offline
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 font-mono">
                          {check.responseTimeMs ? `${check.responseTimeMs}ms` : "-"}
                        </td>
                        <td className="px-6 py-4 text-xs">{check.errorMessage || "-"}</td>
                        <td className="px-6 py-4 text-right">
                          {(check.status === "degraded" || check.status === "offline") && (
                            <button
                              onClick={() => handleAnalyze(check)}
                              disabled={analyzingCheckId === check._id}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded-md hover:bg-indigo-500/20 transition-colors"
                            >
                              {analyzingCheckId === check._id ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" /> Analyzing...
                                </>
                              ) : (
                                <>
                                  <img src="/ai-icon.svg" alt="AI" className="w-6 h-6 object-contain" /> Analyze Issue
                                </>
                              )}
                            </button>
                          )}
                        </td>
                      </tr>
                      {expandedCheckId === check._id && (
                        <tr className="bg-indigo-950/20 border-b border-indigo-900/30">
                          <td colSpan={6} className="px-6 py-6">
                            <div className="flex flex-col gap-4">
                              <h4 className="text-indigo-400 font-medium flex items-center gap-2">
                                <img src="/ai-icon.svg" alt="AI" className="w-6 h-6 object-contain" /> AI Root Cause Analysis
                              </h4>
                              {analyzingCheckId === check._id ? (
                                <div className="flex items-center gap-3 text-zinc-400 text-sm">
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  Analyzing recent stack traces and monitor logs...
                                </div>
                              ) : check.aiAnalysis ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  <div className="space-y-4">
                                    <div>
                                      <div className="text-xs font-semibold text-zinc-500 uppercase mb-1">
                                        Summary
                                      </div>
                                      <div className="text-sm text-zinc-300">{check.aiAnalysis.summary}</div>
                                    </div>
                                    <div>
                                      <div className="text-xs font-semibold text-zinc-500 uppercase mb-1">
                                        Root Cause
                                      </div>
                                      <div className="text-sm text-zinc-300 prose prose-sm prose-invert max-w-none">
                                        <ReactMarkdown>{check.aiAnalysis.likelyCause || ""}</ReactMarkdown>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="space-y-4 border-l border-indigo-900/50 pl-6">
                                    <div>
                                      <div className="text-xs font-semibold text-zinc-500 uppercase mb-1">
                                        Suggested Fix
                                      </div>
                                      <div className="text-sm text-zinc-300 prose prose-sm prose-invert max-w-none">
                                        <ReactMarkdown>{check.aiAnalysis.suggestedFix || ""}</ReactMarkdown>
                                      </div>
                                    </div>
                                    {check.aiAnalysis.canAutoFix && (
                                      <div className="pt-2">
                                        {check.aiAnalysis.fix_pr_url ? (
                                          <a
                                            href={check.aiAnalysis.fix_pr_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-md hover:bg-emerald-500/30 transition-colors text-sm font-medium"
                                          >
                                            <GitPullRequest className="w-4 h-4" /> View Pull Request
                                          </a>
                                        ) : (
                                          <button
                                            onClick={() => handleFix(check)}
                                            disabled={fixingCheckId === check._id}
                                            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors text-sm font-medium"
                                          >
                                            {fixingCheckId === check._id ? (
                                              <>
                                                <Loader2 className="w-4 h-4 animate-spin" /> Rewriting Code &amp; Creating PR...
                                              </>
                                            ) : (
                                              <>
                                                <GitPullRequest className="w-4 h-4" /> Auto-Fix with AI
                                              </>
                                            )}
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div className="text-zinc-500 text-sm">Analysis failed or not available.</div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-zinc-500">
                      No recent checks available in this timeframe. Click &quot;Start Monitoring&quot; or &quot;Check Now&quot; above to trigger a check.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {checksPagination.totalChecks > 0 && (
            <div className="flex flex-col gap-3 border-t border-zinc-800 bg-black/30 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-zinc-500">
                Page {checksPagination.page} of {checksPagination.totalPages}
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setChecksPage((current) => Math.max(current - 1, 1))}
                  disabled={!checksPagination.hasPreviousPage}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-800 px-2.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Previous
                </button>
                <button
                  onClick={() => setChecksPage((current) => current + 1)}
                  disabled={!checksPagination.hasNextPage}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-800 px-2.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
