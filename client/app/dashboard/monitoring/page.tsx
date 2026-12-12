"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Loader2,
  Plus,
  Search,
  Play,
  Pause,
  Square,
  RefreshCw,
  ArrowUpRight,
  Globe,
  Server,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  ExternalLink,
} from "lucide-react";
import { ProjectAvatar } from "@/components/dashboard/ProjectAvatar";

type MonitorInfo = {
  _id: string;
  type: "frontend" | "backend";
  url: string;
  healthPath?: string;
  status: "online" | "offline" | "degraded" | "paused" | "stopped" | "unknown";
  isEnabled: boolean;
  uptimePercentage?: number;
  lastResponseTimeMs?: number | null;
  lastCheckedAt?: string | null;
  totalChecks?: number;
};

type Project = {
  _id: string;
  repoName?: string;
  repoFullName?: string;
  name?: string;
  status?: string;
  deployedUrls?: {
    frontendUrl?: string | null;
    backendUrl?: string | null;
  };
  monitors?: MonitorInfo[];
};

type FilterTab = "all" | "online" | "issues" | "paused" | "unstarted";

export default function MonitoringProjectSelectorPage() {
  const router = useRouter();
  const apiBase = process.env.NEXT_PUBLIC_API_URL || "";

  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "info" | "error"; text: string } | null>(
    null
  );

  const fetchOverview = useCallback(
    async (signal?: AbortSignal, manual = false) => {
      try {
        if (manual) setRefreshing(true);
        const response = await fetch(`${apiBase}/api/monitors/overview`, {
          credentials: "include",
          signal,
        });
        if (signal?.aborted) return;
        if (!response.ok) {
          setBanner({ type: "error", text: "Failed to load monitoring overview." });
          return;
        }
        const data = await response.json();
        setProjects(Array.isArray(data.projects) ? data.projects : []);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Failed to load projects for monitoring:", error);
        setBanner({ type: "error", text: "Network error loading monitoring overview." });
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
          setRefreshing(false);
        }
      }
    },
    [apiBase]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchOverview(controller.signal);
    const interval = setInterval(() => void fetchOverview(undefined, false), 60000);
    return () => {
      clearInterval(interval);
      controller.abort();
    };
  }, [fetchOverview]);

  const runAction = async (
    key: string,
    endpoint: string,
    method: "POST" | "PATCH",
    onSuccessMessage: (data: any) => { type: "success" | "info" | "error"; text: string }
  ) => {
    setBanner(null);
    try {
      setBusyKey(key);
      const res = await fetch(`${apiBase}${endpoint}`, {
        method,
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setBanner(onSuccessMessage(data));
        await fetchOverview();
      } else {
        setBanner({ type: "error", text: data.error || "Monitoring action failed." });
      }
    } catch (err) {
      console.error("Monitor overview action failed:", err);
      setBanner({ type: "error", text: "Network error performing monitoring action." });
    } finally {
      setBusyKey(null);
    }
  };

  const kpis = useMemo(() => {
    const allMonitors = projects.flatMap((p) => p.monitors || []);
    const onlineCount = allMonitors.filter((m) => m.status === "online").length;
    const issueCount = allMonitors.filter(
      (m) => m.status === "offline" || m.status === "degraded"
    ).length;
    const pausedOrStoppedCount = allMonitors.filter(
      (m) => !m.isEnabled || m.status === "paused" || m.status === "stopped"
    ).length;
    const latencies = allMonitors
      .map((m) => m.lastResponseTimeMs)
      .filter((v): v is number => typeof v === "number" && v > 0);
    const avgLatency =
      latencies.length > 0
        ? Math.round(latencies.reduce((sum, n) => sum + n, 0) / latencies.length)
        : null;

    return {
      totalProjects: projects.length,
      totalMonitors: allMonitors.length,
      onlineCount,
      issueCount,
      pausedOrStoppedCount,
      avgLatency,
    };
  }, [projects]);

  const visibleProjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return projects.filter((project) => {
      const mons = project.monitors || [];
      if (query) {
        const matchesText =
          (project.repoName || project.name || "").toLowerCase().includes(query) ||
          (project.repoFullName || "").toLowerCase().includes(query) ||
          mons.some((m) => (m.url || "").toLowerCase().includes(query));
        if (!matchesText) return false;
      }

      if (filterTab === "online") {
        return mons.length > 0 && mons.every((m) => m.status === "online");
      }
      if (filterTab === "issues") {
        return mons.some((m) => m.status === "offline" || m.status === "degraded");
      }
      if (filterTab === "paused") {
        return mons.some((m) => !m.isEnabled || m.status === "paused" || m.status === "stopped");
      }
      if (filterTab === "unstarted") {
        return mons.length === 0 || mons.every((m) => m.status === "stopped");
      }
      return true;
    });
  }, [projects, searchQuery, filterTab]);

  const pillClass = (status: MonitorInfo["status"]) => {
    if (status === "online") return "bg-emerald-600 text-white border-emerald-500";
    if (status === "degraded") return "bg-amber-600 text-white border-amber-500";
    if (status === "paused") return "bg-amber-600 text-white border-amber-500";
    if (status === "stopped" || status === "offline")
      return "bg-rose-600 text-white border-rose-500";
    return "bg-zinc-800 text-zinc-200 border-zinc-700";
  };

  return (
    <div className="w-full flex-1 bg-black px-5 sm:px-8 py-8 text-white">
      <section className="mx-auto w-full max-w-7xl space-y-6">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800 pb-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-[#141417]">
              <Activity className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-white tracking-tight">Service Monitoring</h1>
              <p className="text-sm text-zinc-400 mt-0.5">
                Auto-monitors deployed Frontend &amp; Backend URLs every 30 minutes.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void fetchOverview(undefined, true)}
              disabled={refreshing || busyKey !== null}
              title="Refresh monitoring overview"
              className="inline-flex items-center justify-center h-10 w-10 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] text-white transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() =>
                void runAction("start-all", "/api/monitors/start-all", "POST", (data) => {
                  const res = data.result || {};
                  return {
                    type: res.created > 0 || res.probed > 0 ? "success" : "info",
                    text: `Start All Deployed finished: ${res.created || 0} created, ${res.enabled || 0} resumed, ${res.probed || 0} checked (${res.skipped || 0} skipped without deployed URLs).`,
                  };
                })
              }
              disabled={busyKey !== null}
              className="inline-flex items-center gap-2 h-10 whitespace-nowrap rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 text-sm font-semibold text-white transition-colors disabled:opacity-50"
            >
              {busyKey === "start-all" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              Start All Deployed
            </button>
            <button
              type="button"
              onClick={() => router.push("/dashboard/new-deployment")}
              className="inline-flex items-center gap-2 h-10 whitespace-nowrap rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] px-4 text-sm font-semibold text-white transition-colors"
            >
              <Plus className="h-4 w-4" />
              New Project
            </button>
          </div>
        </header>

        {/* Action Feedback Banner */}
        {banner && (
          <div
            className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-sm font-medium ${
              banner.type === "success"
                ? "border-emerald-600 bg-emerald-950 text-emerald-100"
                : banner.type === "error"
                  ? "border-rose-600 bg-rose-950 text-rose-100"
                  : "border-zinc-700 bg-[#141417] text-zinc-100"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {banner.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-zinc-300" />
              )}
              <span>{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-zinc-400 hover:text-white p-1 rounded"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Top KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-zinc-800 bg-[#141417] p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-400 mb-2">
              <span>Projects / Monitors</span>
              <Server className="h-4 w-4 text-zinc-400" />
            </div>
            <p className="text-3xl font-bold text-white tabular-nums">{kpis.totalProjects}</p>
            <p className="text-xs text-zinc-400 mt-1">
              <span className="font-semibold text-zinc-200">{kpis.totalMonitors}</span> active probes configured
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-[#141417] p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-400 mb-2">
              <span>Healthy Online</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="text-3xl font-bold text-emerald-400 tabular-nums">{kpis.onlineCount}</p>
            <p className="text-xs text-zinc-400 mt-1">Passing 30-minute availability probes</p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-[#141417] p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-400 mb-2">
              <span>Avg Response Latency</span>
              <Clock className="h-4 w-4 text-sky-400" />
            </div>
            <p className="text-3xl font-bold text-white tabular-nums">
              {kpis.avgLatency !== null ? `${kpis.avgLatency} ms` : "—"}
            </p>
            <p className="text-xs text-zinc-400 mt-1">Across last completed health checks</p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-[#141417] p-5">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-400 mb-2">
              <span>Issues / Paused</span>
              <AlertCircle
                className={`h-4 w-4 ${kpis.issueCount > 0 ? "text-rose-400" : "text-amber-400"}`}
              />
            </div>
            <p className="text-3xl font-bold text-white tabular-nums">
              {kpis.issueCount}{" "}
              <span className="text-base font-medium text-zinc-400">
                / {kpis.pausedOrStoppedCount} paused
              </span>
            </p>
            <p className="text-xs text-zinc-400 mt-1">Degraded, offline, paused, or stopped</p>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Find by project name, repo, or monitored URL..."
              className="h-11 w-full rounded-xl border border-zinc-800 bg-[#141417] py-2 pl-10 pr-4 text-sm font-medium text-white outline-none transition-colors focus:border-zinc-500 placeholder:text-zinc-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-800 bg-[#141417] p-1">
            {(
              [
                { id: "all", label: "All" },
                { id: "online", label: "Online" },
                { id: "issues", label: "Issues" },
                { id: "paused", label: "Paused / Stopped" },
                { id: "unstarted", label: "Unstarted" },
              ] as Array<{ id: FilterTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  filterTab === tab.id
                    ? "bg-[#27272e] text-white border border-zinc-700"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Project Boxes */}
        <div className="space-y-4">
          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-32 rounded-2xl border border-zinc-800 bg-[#141417] animate-pulse"
                />
              ))}
            </div>
          ) : visibleProjects.length ? (
            visibleProjects.map((project) => {
              const mons = project.monitors || [];
              const anyEnabled = mons.some((m) => m.isEnabled);
              const anyPausedOrStopped = mons.some((m) => !m.isEnabled);
              const allStopped = mons.length > 0 && mons.every((m) => m.status === "stopped");
              const hasDeployedUrls = Boolean(
                project.deployedUrls?.frontendUrl || project.deployedUrls?.backendUrl
              );
              const projectTitle = project.repoName || project.name || "Untitled project";

              return (
                <div
                  key={project._id}
                  className="rounded-2xl border border-zinc-800 bg-[#141417] overflow-hidden"
                >
                  {/* Card Header */}
                  <div className="px-5 py-4 bg-[#1a1a20] border-b border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => router.push(`/dashboard/projects/${project._id}/monitoring`)}
                      className="flex items-center gap-3.5 text-left group min-w-0"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-zinc-700 bg-black">
                        <ProjectAvatar project={project} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-base font-semibold text-white group-hover:text-zinc-200 transition-colors">
                            {projectTitle}
                          </span>
                          {mons.length === 0 ? (
                            hasDeployedUrls ? (
                              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-indigo-600 text-white">
                                Ready to monitor
                              </span>
                            ) : (
                              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md border border-zinc-700 bg-[#232329] text-zinc-200">
                                Not deployed yet
                              </span>
                            )
                          ) : (
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md border border-zinc-700 bg-[#232329] text-zinc-200">
                              {mons.length} {mons.length === 1 ? "probe" : "probes"}
                            </span>
                          )}
                        </div>
                        {project.repoFullName && (
                          <p className="text-xs text-zinc-400 truncate mt-0.5">
                            {project.repoFullName}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {mons.length === 0 || allStopped ? (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              `start-${project._id}`,
                              `/api/projects/${project._id}/monitors/start`,
                              "POST",
                              (data) => {
                                const createdMons = Array.isArray(data.monitors) ? data.monitors : [];
                                if (createdMons.length === 0) {
                                  return {
                                    type: "info",
                                    text: `No deployed Frontend or Backend URL found for "${projectTitle}". Deploy it first to enable automatic probes.`,
                                  };
                                }
                                return {
                                  type: "success",
                                  text: `Started monitoring for "${projectTitle}" (${createdMons.length} probe${createdMons.length === 1 ? "" : "s"} active).`,
                                };
                              }
                            )
                          }
                          disabled={busyKey !== null}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 transition-colors"
                        >
                          {busyKey === `start-${project._id}` ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                          Start Monitoring
                        </button>
                      ) : (
                        <>
                          {anyEnabled && (
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `check-${project._id}`,
                                  `/api/projects/${project._id}/monitors/check-now`,
                                  "POST",
                                  (data) => ({
                                    type: "success",
                                    text: `Checked "${projectTitle}": ${data.checkedCount ?? mons.length} probe(s) executed.`,
                                  })
                                )
                              }
                              disabled={busyKey !== null}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#232329] text-white border border-zinc-700 hover:bg-[#2d2d35] disabled:opacity-50 transition-colors"
                            >
                              {busyKey === `check-${project._id}` ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                              )}
                              Check Now
                            </button>
                          )}
                          {anyEnabled && (
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `pause-${project._id}`,
                                  `/api/projects/${project._id}/monitors/pause`,
                                  "PATCH",
                                  () => ({
                                    type: "info",
                                    text: `Paused monitoring for "${projectTitle}".`,
                                  })
                                )
                              }
                              disabled={busyKey !== null}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#232329] text-amber-300 border border-zinc-700 hover:bg-[#2d2d35] disabled:opacity-50 transition-colors"
                            >
                              <Pause className="h-3.5 w-3.5" /> Pause
                            </button>
                          )}
                          {anyPausedOrStopped && (
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `resume-${project._id}`,
                                  `/api/projects/${project._id}/monitors/resume`,
                                  "PATCH",
                                  () => ({
                                    type: "success",
                                    text: `Resumed monitoring and ran immediate check for "${projectTitle}".`,
                                  })
                                )
                              }
                              disabled={busyKey !== null}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 transition-colors"
                            >
                              <Play className="h-3.5 w-3.5" /> Resume
                            </button>
                          )}
                          {!allStopped && (
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `stop-${project._id}`,
                                  `/api/projects/${project._id}/monitors/stop`,
                                  "PATCH",
                                  () => ({
                                    type: "info",
                                    text: `Stopped monitoring for "${projectTitle}".`,
                                  })
                                )
                              }
                              disabled={busyKey !== null}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#232329] text-rose-300 border border-zinc-700 hover:bg-[#2d2d35] disabled:opacity-50 transition-colors"
                            >
                              <Square className="h-3.5 w-3.5" /> Stop
                            </button>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => router.push(`/dashboard/projects/${project._id}/monitoring`)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#232329] text-white border border-zinc-700 hover:bg-[#2d2d35] transition-colors"
                      >
                        Dashboard <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Card Body: Per-Monitor Rows or Detected Deploy URLs */}
                  <div className="p-4 sm:p-5 bg-[#101013]">
                    {mons.length > 0 ? (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                        {mons.map((m) => {
                          const targetUrl =
                            m.healthPath && m.healthPath !== "/"
                              ? `${m.url.replace(/\/$/, "")}${m.healthPath}`
                              : m.url;
                          return (
                            <div
                              key={m._id}
                              className="rounded-xl border border-zinc-800 bg-[#16161b] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-white">
                                    {m.type === "frontend" ? (
                                      <Globe className="h-3.5 w-3.5 text-emerald-400" />
                                    ) : (
                                      <Server className="h-3.5 w-3.5 text-sky-400" />
                                    )}
                                    {m.type}
                                  </span>
                                  <span
                                    className={`text-xs px-2.5 py-0.5 rounded-md border font-semibold capitalize ${pillClass(
                                      m.status
                                    )}`}
                                  >
                                    {m.status}
                                    {typeof m.uptimePercentage === "number" && m.totalChecks
                                      ? ` · ${m.uptimePercentage.toFixed(1)}%`
                                      : ""}
                                  </span>
                                  {typeof m.lastResponseTimeMs === "number" && (
                                    <span className="text-xs font-semibold text-zinc-200 bg-[#232329] border border-zinc-700 rounded-md px-2.5 py-0.5">
                                      {m.lastResponseTimeMs} ms
                                    </span>
                                  )}
                                </div>

                                <a
                                  href={targetUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white truncate max-w-full"
                                >
                                  <span className="truncate">{targetUrl}</span>
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </a>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void runAction(
                                      `m-check-${m._id}`,
                                      `/api/monitors/${m._id}/check-now`,
                                      "POST",
                                      (data) => ({
                                        type: "success",
                                        text: `Checked ${projectTitle} (${m.type}): ${data.monitor?.status || "done"}${
                                          data.monitor?.lastResponseTimeMs
                                            ? ` in ${data.monitor.lastResponseTimeMs}ms`
                                            : ""
                                        }.`,
                                      })
                                    )
                                  }
                                  disabled={busyKey !== null}
                                  title="Run check now"
                                  className="p-2 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] text-white disabled:opacity-40 transition-colors"
                                >
                                  {busyKey === `m-check-${m._id}` ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <RefreshCw className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                {m.isEnabled ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void runAction(
                                        `m-pause-${m._id}`,
                                        `/api/monitors/${m._id}/pause`,
                                        "PATCH",
                                        () => ({
                                          type: "info",
                                          text: `Paused ${projectTitle} (${m.type}) monitor.`,
                                        })
                                      )
                                    }
                                    disabled={busyKey !== null}
                                    title="Pause monitor"
                                    className="p-2 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] text-amber-300 disabled:opacity-40 transition-colors"
                                  >
                                    <Pause className="h-3.5 w-3.5" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void runAction(
                                        `m-resume-${m._id}`,
                                        `/api/monitors/${m._id}/resume`,
                                        "PATCH",
                                        () => ({
                                          type: "success",
                                          text: `Resumed ${projectTitle} (${m.type}) monitor.`,
                                        })
                                      )
                                    }
                                    disabled={busyKey !== null}
                                    title="Resume monitor"
                                    className="p-2 rounded-lg border border-emerald-500 bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40 transition-colors"
                                  >
                                    <Play className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                {m.status !== "stopped" && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void runAction(
                                        `m-stop-${m._id}`,
                                        `/api/monitors/${m._id}/stop`,
                                        "PATCH",
                                        () => ({
                                          type: "info",
                                          text: `Stopped ${projectTitle} (${m.type}) monitor.`,
                                        })
                                      )
                                    }
                                    disabled={busyKey !== null}
                                    title="Stop monitor"
                                    className="p-2 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] text-rose-300 disabled:opacity-40 transition-colors"
                                  >
                                    <Square className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : hasDeployedUrls ? (
                      <div className="rounded-xl border border-zinc-800 bg-[#16161b] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-200">
                        <div className="flex flex-wrap items-center gap-3">
                          {project.deployedUrls?.frontendUrl && (
                            <span className="font-medium text-zinc-200">
                              Frontend: {project.deployedUrls.frontendUrl}
                            </span>
                          )}
                          {project.deployedUrls?.backendUrl && (
                            <span className="font-medium text-zinc-200">
                              Backend: {project.deployedUrls.backendUrl}
                            </span>
                          )}
                        </div>
                        <span className="text-zinc-400">
                          Click &ldquo;Start Monitoring&rdquo; to probe &amp; register 30m scheduled checks.
                        </span>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-zinc-800 bg-[#16161b] px-4 py-3 text-xs font-medium text-zinc-400">
                        No deployed Frontend or Backend URLs recorded yet for this project. Deploy the service first or open its Dashboard.
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="py-12 text-center text-sm text-zinc-400 border border-zinc-800 rounded-2xl bg-[#141417]">
              No matching projects found for this filter.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
