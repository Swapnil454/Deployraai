"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Activity, Loader2, Plus, Search, Play, Pause, Square, RefreshCw, ArrowUpRight } from "lucide-react";
import { ProjectAvatar } from "@/components/dashboard/ProjectAvatar";

type MonitorInfo = {
  _id: string;
  type: "frontend" | "backend";
  url: string;
  status: "online" | "offline" | "degraded" | "paused" | "stopped" | "unknown";
  isEnabled: boolean;
  uptimePercentage?: number;
  lastResponseTimeMs?: number | null;
  totalChecks?: number;
};

type Project = {
  _id: string;
  repoName?: string;
  repoFullName?: string;
  name?: string;
  monitors?: MonitorInfo[];
};

export default function MonitoringProjectSelectorPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const fetchOverview = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/monitors/overview`, {
        credentials: "include",
        signal,
      });
      if (signal?.aborted || !response.ok) return;
      const data = await response.json();
      setProjects(Array.isArray(data.projects) ? data.projects : []);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Failed to load projects for monitoring:", error);
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void fetchOverview(controller.signal);
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchOverview]);

  const runAction = async (key: string, endpoint: string, method: "POST" | "PATCH") => {
    try {
      setBusyKey(key);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}${endpoint}`, {
        method,
        credentials: "include",
      });
      if (res.ok) {
        await fetchOverview();
      }
    } catch (err) {
      console.error("Monitor overview action failed:", err);
    } finally {
      setBusyKey(null);
    }
  };

  const visibleProjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return projects;

    return projects.filter((project) =>
      (project.repoName || project.name || "").toLowerCase().includes(query)
    );
  }, [projects, searchQuery]);

  const pillClass = (status: MonitorInfo["status"]) => {
    if (status === "online") return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
    if (status === "degraded") return "bg-amber-500/10 text-amber-400 border-amber-500/20";
    if (status === "paused") return "bg-amber-500/10 text-amber-300 border-amber-500/20";
    if (status === "stopped" || status === "offline") return "bg-red-500/10 text-red-400 border-red-500/20";
    return "bg-zinc-800 text-zinc-400 border-zinc-700";
  };

  return (
    <main className="flex min-h-[calc(100vh-48px)] w-full flex-1 flex-col items-center bg-black px-6 py-10">
      <section className="w-full max-w-4xl">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-500/20 bg-indigo-500/10">
              <Activity className="h-[18px] w-[18px] text-indigo-400" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-white">Service Monitoring</h1>
              <p className="text-sm text-zinc-400">Auto-monitors deployed Frontend &amp; Backend URLs every 30 minutes</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void runAction("start-all", "/api/monitors/start-all", "POST")}
              disabled={busyKey !== null}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white transition disabled:opacity-50"
            >
              {busyKey === "start-all" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Start All Deployed
            </button>
            <button
              type="button"
              onClick={() => router.push("/dashboard/new-deployment")}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-[#0a0a0a] hover:bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-300 transition"
            >
              <Plus className="h-3.5 w-3.5" /> New Project
            </button>
          </div>
        </div>

        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Find project..."
            className="h-10 w-full rounded-md border border-zinc-800 bg-[#0a0a0a] py-2 pl-9 pr-3 text-sm font-medium text-white outline-none transition focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400/20 placeholder:text-zinc-500"
          />
        </div>

        <div className="space-y-3">
          {isLoading ? (
            <div className="flex justify-center py-14"><Loader2 className="h-6 w-6 animate-spin text-zinc-500" /></div>
          ) : visibleProjects.length ? (
            visibleProjects.map((project) => {
              const mons = project.monitors || [];
              const anyEnabled = mons.some((m) => m.isEnabled);
              const anyPausedOrStopped = mons.some((m) => !m.isEnabled);
              const allStopped = mons.length > 0 && mons.every((m) => m.status === "stopped");

              return (
                <div
                  key={project._id}
                  className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border border-zinc-800/80 bg-[#0a0a0a] p-4 hover:border-zinc-700 transition"
                >
                  <button
                    type="button"
                    onClick={() => router.push(`/dashboard/projects/${project._id}/monitoring`)}
                    className="flex items-center gap-3 text-left group min-w-0"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full">
                      <ProjectAvatar project={project} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-white group-hover:text-indigo-300 transition">
                          {project.repoName || project.name || "Untitled project"}
                        </span>
                        {mons.length === 0 ? (
                          <span className="text-[11px] px-2 py-0.5 rounded-full border border-zinc-800 text-zinc-500">
                            No deployed URLs yet
                          </span>
                        ) : (
                          mons.map((m) => (
                            <span key={m._id} className={`text-[11px] px-2 py-0.5 rounded-full border font-medium capitalize ${pillClass(m.status)}`}>
                              {m.type}: {m.status}
                              {typeof m.uptimePercentage === "number" && m.totalChecks ? ` (${m.uptimePercentage.toFixed(1)}%)` : ""}
                            </span>
                          ))
                        )}
                      </div>
                      {project.repoFullName && (
                        <p className="text-xs text-zinc-500 truncate mt-0.5">{project.repoFullName}</p>
                      )}
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {mons.length === 0 || allStopped ? (
                      <button
                        type="button"
                        onClick={() => void runAction(`start-${project._id}`, `/api/projects/${project._id}/monitors/start`, "POST")}
                        disabled={busyKey !== null}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-600/30 disabled:opacity-50"
                      >
                        {busyKey === `start-${project._id}` ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                        Start
                      </button>
                    ) : (
                      <>
                        {anyEnabled && (
                          <button
                            type="button"
                            onClick={() => void runAction(`check-${project._id}`, `/api/projects/${project._id}/monitors/check-now`, "POST")}
                            disabled={busyKey !== null}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-zinc-900 text-zinc-300 border border-zinc-700 hover:bg-zinc-800 disabled:opacity-50"
                          >
                            {busyKey === `check-${project._id}` ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                            Check
                          </button>
                        )}
                        {anyEnabled && (
                          <button
                            type="button"
                            onClick={() => void runAction(`pause-${project._id}`, `/api/projects/${project._id}/monitors/pause`, "PATCH")}
                            disabled={busyKey !== null}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-amber-500/10 text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 disabled:opacity-50"
                          >
                            <Pause className="h-3 w-3" /> Pause
                          </button>
                        )}
                        {anyPausedOrStopped && (
                          <button
                            type="button"
                            onClick={() => void runAction(`resume-${project._id}`, `/api/projects/${project._id}/monitors/resume`, "PATCH")}
                            disabled={busyKey !== null}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20 disabled:opacity-50"
                          >
                            <Play className="h-3 w-3" /> Resume
                          </button>
                        )}
                        {!allStopped && (
                          <button
                            type="button"
                            onClick={() => void runAction(`stop-${project._id}`, `/api/projects/${project._id}/monitors/stop`, "PATCH")}
                            disabled={busyKey !== null}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-red-500/10 text-red-300 border border-red-500/30 hover:bg-red-500/20 disabled:opacity-50"
                          >
                            <Square className="h-3 w-3" /> Stop
                          </button>
                        )}
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => router.push(`/dashboard/projects/${project._id}/monitoring`)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium bg-zinc-900 text-white border border-zinc-800 hover:border-zinc-600"
                    >
                      Dashboard <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="py-10 text-center text-sm text-zinc-500 border border-zinc-800 rounded-xl bg-[#0a0a0a]">No projects found.</p>
          )}
        </div>
      </section>
    </main>
  );
}
