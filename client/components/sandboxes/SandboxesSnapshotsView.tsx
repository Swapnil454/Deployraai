"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Camera,
  CheckCircle2,
  Clock,
  FolderGit2,
  History,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  X,
  Zap,
} from "lucide-react";

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/sandboxes`;

export function SandboxesSnapshotsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = searchParams?.get("projectId") || "";

  const [snapshots, setSnapshots] = useState<any[]>([]);
  const [sandboxes, setSandboxes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [workloadFilter, setWorkloadFilter] = useState<string>("all");
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const q = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
      const [snapRes, sbRes] = await Promise.all([
        fetch(`${API_BASE}/snapshots/list${q}`, { credentials: "include" }),
        fetch(`${API_BASE}${q}`, { credentials: "include" }),
      ]);
      const [snapData, sbData] = await Promise.all([snapRes.json(), sbRes.json()]);
      if (!snapRes.ok) throw new Error(snapData.error || "Failed to load snapshots");
      setSnapshots(Array.isArray(snapData.snapshots) ? snapData.snapshots : []);
      if (sbRes.ok) {
        setSandboxes(Array.isArray(sbData.sandboxes) ? sbData.sandboxes : []);
      }
    } catch (err: any) {
      setErrorBanner(err?.message || "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredSnapshots = useMemo(() => {
    return snapshots.filter((snap) => {
      if (workloadFilter !== "all" && (snap.workloadType || "my-code") !== workloadFilter) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        String(snap.name || "").toLowerCase().includes(q) ||
        String(snap.description || "").toLowerCase().includes(q) ||
        String(snap.repoFullName || "").toLowerCase().includes(q) ||
        String(snap.baseTemplate || "").toLowerCase().includes(q)
      );
    });
  }, [snapshots, searchQuery, workloadFilter]);

  const handleLaunchFromSnapshot = async (snap: any) => {
    setLaunchingId(snap._id);
    setErrorBanner(null);
    try {
      const res = await fetch(API_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: `${snap.name}-restored`,
          snapshotId: snap._id,
          workloadType: snap.workloadType || "my-code",
          runtime: snap.runtime || "gvisor",
          projectId: snap.projectId?._id || projectId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to restore sandbox");
      router.push(projectId ? `/dashboard/sandboxes/${projectId}` : "/dashboard/sandboxes");
    } catch (err: any) {
      setErrorBanner(err?.message);
    } finally {
      setLaunchingId(null);
    }
  };

  const handleDeleteSnapshot = async (snap: any) => {
    setDeletingId(snap._id);
    try {
      const res = await fetch(`${API_BASE}/snapshots/${snap._id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete snapshot");
      setSnapshots((prev) => prev.filter((s) => s._id !== snap._id));
      showToast(`Deleted snapshot "${snap.name}".`);
    } catch (err: any) {
      setErrorBanner(err?.message);
    } finally {
      setDeletingId(null);
    }
  };

  const overviewHref = projectId ? `/dashboard/sandboxes/${projectId}` : "/dashboard/sandboxes";

  const workloadStyle = (w: string) => {
    if (w === "coding-agent") {
      return {
        label: "AI Agent",
        pillClass: "border-[#2a4270] bg-[#121e33] text-sky-200",
      };
    }
    if (w === "ai-code") {
      return {
        label: "Offline Safe",
        pillClass: "border-[#634419] bg-[#241a0d] text-amber-200",
      };
    }
    return {
      label: "Dev Server",
      pillClass: "border-[#1d543b] bg-[#0e241a] text-emerald-200",
    };
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5 text-zinc-100 font-sans antialiased">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[24px] xl:text-[30px] font-semibold tracking-tight text-white leading-tight">
            Snapshots
          </h1>
          <p className="text-[13.5px] xl:text-[15.5px] text-zinc-300 mt-1">
            Reusable workspace images containing your installed tools, dependencies, and project files.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-nowrap shrink-0">
          <Link
            href={overviewHref}
            className="inline-flex items-center gap-1.5 xl:gap-2 rounded-lg border border-zinc-700 bg-[#15151c] hover:bg-[#1e1e28] h-9 xl:h-10 px-3 xl:px-4 text-[13px] xl:text-[14.5px] font-medium text-white whitespace-nowrap transition-colors"
          >
            <ArrowLeft className="h-4 w-4 text-zinc-300 shrink-0" />
            <span>Back to Overview</span>
          </Link>

          <button
            type="button"
            onClick={loadData}
            title="Refresh"
            aria-label="Refresh"
            className="inline-flex items-center justify-center rounded-lg border border-zinc-700 bg-[#15151c] hover:bg-[#1e1e28] h-9 w-9 xl:h-10 xl:w-10 text-white shrink-0 transition-colors"
          >
            <RefreshCw className={`h-4 w-4 text-sky-300 ${loading ? "animate-spin" : ""}`} />
          </button>

          <Link
            href={overviewHref}
            className="inline-flex items-center gap-1.5 xl:gap-2 rounded-lg bg-white hover:bg-zinc-200 text-black h-9 xl:h-10 px-3.5 xl:px-4.5 text-[13px] xl:text-[14.5px] font-semibold whitespace-nowrap transition-colors"
          >
            <Box className="h-4 w-4 shrink-0" />
            <span>Open Sandboxes</span>
          </Link>
        </div>
      </div>

      {/* Compact Colorful 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-zinc-800 bg-[#111116] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-lg border border-[#3c2d6b] bg-[#1c1633] flex items-center justify-center shrink-0">
              <Camera className="h-4 w-4 text-violet-300" />
            </span>
            <span className="text-[14px] font-medium text-zinc-200 truncate">Saved Snapshots</span>
          </div>
          <span className="text-[20px] font-semibold text-white tabular-nums shrink-0">
            {snapshots.length}
            <span className="text-[13.5px] font-normal text-zinc-400"> / 20</span>
          </span>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#111116] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-lg border border-[#24436b] bg-[#112036] flex items-center justify-center shrink-0">
              <History className="h-4 w-4 text-sky-300" />
            </span>
            <span className="text-[14px] font-medium text-zinc-200 truncate">Workspace History</span>
          </div>
          <span className="text-[20px] font-semibold text-white tabular-nums shrink-0">{sandboxes.length}</span>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#111116] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-lg border border-[#1d543b] bg-[#0f261c] flex items-center justify-center shrink-0">
              <Zap className="h-4 w-4 text-emerald-300" />
            </span>
            <span className="text-[14px] font-medium text-zinc-200 truncate">Boot Mode</span>
          </div>
          <span className="rounded-md border border-[#1f593f] bg-[#10291e] px-2.5 py-1 text-[13.5px] font-semibold text-emerald-200 shrink-0">
            Instant
          </span>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#111116] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-lg border border-[#2b3b6e] bg-[#141c38] flex items-center justify-center shrink-0">
              <Clock className="h-4 w-4 text-indigo-300" />
            </span>
            <span className="text-[14px] font-medium text-zinc-200 truncate">Retention</span>
          </div>
          <span className="rounded-md border border-zinc-700 bg-[#18181f] px-2.5 py-1 text-[13.5px] font-semibold text-white shrink-0">
            30 Days
          </span>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#111116] p-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search snapshots by name, notes, repository, or template..."
            className="w-full rounded-lg border border-zinc-700 bg-[#09090b] pl-10 pr-4 py-2.5 text-[14.5px] text-white placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: "all", label: "All" },
            { id: "coding-agent", label: "AI Agent" },
            { id: "my-code", label: "Dev Server" },
            { id: "ai-code", label: "Offline Safe" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setWorkloadFilter(tab.id)}
              className={`rounded-lg px-4 py-2 text-[14px] font-medium transition-colors ${
                workloadFilter === tab.id
                  ? "bg-white text-black font-semibold"
                  : "border border-zinc-700 bg-[#18181f] text-zinc-200 hover:bg-[#22222c]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {errorBanner && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-800 bg-[#211013] px-4 py-3 text-[14.5px] text-red-100">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner(null)} className="text-red-300 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Snapshots Section */}
      {loading ? (
        <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-14 flex flex-col items-center justify-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-sky-300" />
          <span className="text-[14.5px] text-zinc-300">Loading saved snapshots...</span>
        </div>
      ) : snapshots.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-8 sm:p-10">
          <div className="max-w-2xl mx-auto text-center space-y-5">
            <div className="mx-auto h-14 w-14 rounded-xl border border-[#3c2d6b] bg-[#1c1633] flex items-center justify-center">
              <Camera className="h-7 w-7 text-violet-300" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-[21px] font-semibold text-white">No snapshots saved yet</h3>
              <p className="text-[15px] text-zinc-300 leading-relaxed">
                Start a sandbox, set up your packages or files, and click{" "}
                <span className="text-white font-semibold">Save Snapshot</span> to reuse it anytime.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
              {[
                {
                  title: "Installed Packages",
                  desc: "Keeps node_modules, Python venvs, and CLIs ready.",
                  color: "text-emerald-300",
                },
                {
                  title: "Repository & Edits",
                  desc: "Preserves cloned codebases and workspace files.",
                  color: "text-sky-300",
                },
                {
                  title: "1-Click Relaunch",
                  desc: "Spin up new isolated containers from the saved state.",
                  color: "text-violet-300",
                },
              ].map((item) => (
                <div key={item.title} className="rounded-xl border border-zinc-800 bg-[#15151c] p-4 space-y-1">
                  <div className="flex items-center gap-2 text-[14.5px] font-semibold text-white">
                    <CheckCircle2 className={`h-4 w-4 ${item.color} shrink-0`} />
                    <span>{item.title}</span>
                  </div>
                  <p className="text-[13.5px] text-zinc-300 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>

            <div>
              <Link
                href={overviewHref}
                className="inline-flex items-center gap-2 rounded-lg bg-white hover:bg-zinc-200 text-black px-5 py-2.5 text-[15px] font-semibold transition-colors"
              >
                <span>Go to Overview &amp; Launch Sandbox</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      ) : filteredSnapshots.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-10 text-center space-y-2">
          <Layers className="h-9 w-9 text-zinc-400 mx-auto" />
          <h3 className="text-[18px] font-semibold text-white">No matching snapshots</h3>
          <p className="text-[14.5px] text-zinc-300">
            Clear your search query or switch the workload filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSnapshots.map((snap) => {
            const wStyle = workloadStyle(snap.workloadType);
            return (
              <div
                key={snap._id}
                className="rounded-xl border border-zinc-800 bg-[#111116] hover:border-zinc-700 p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[17.5px] font-semibold text-white truncate">{snap.name}</h3>
                    <span className={`rounded-md border px-2.5 py-0.5 text-[12.5px] font-medium shrink-0 ${wStyle.pillClass}`}>
                      {wStyle.label}
                    </span>
                  </div>

                  {snap.description && (
                    <p className="text-[14.5px] text-zinc-300 leading-relaxed">{snap.description}</p>
                  )}

                  <div className="space-y-1.5 text-[14px] text-zinc-200">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-sky-300 shrink-0" />
                      <span>{snap.runtime === "vm" ? "MicroVM Isolation" : "Standard Isolation"}</span>
                    </div>
                    {snap.repoFullName && (
                      <div className="flex items-center gap-2">
                        <FolderGit2 className="h-4 w-4 text-emerald-300 shrink-0" />
                        <span className="truncate">
                          {snap.repoFullName} ({snap.branch || "main"})
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="text-[13.5px] text-zinc-400 pt-1">
                    Saved {new Date(snap.createdAt).toLocaleDateString()} · Expires{" "}
                    {new Date(snap.expiresAt).toLocaleDateString()}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 pt-3 border-t border-zinc-800">
                  <button
                    type="button"
                    disabled={launchingId === snap._id}
                    onClick={() => handleLaunchFromSnapshot(snap)}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-zinc-200 disabled:opacity-50 text-black px-3.5 py-2.5 text-[14.5px] font-semibold transition-colors"
                  >
                    {launchingId === snap._id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    <span>Launch Workspace</span>
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === snap._id}
                    onClick={() => handleDeleteSnapshot(snap)}
                    className="inline-flex items-center justify-center rounded-lg border border-zinc-700 bg-[#18181f] hover:border-red-800 hover:bg-[#2b1216] p-2.5 text-zinc-300 hover:text-red-200 transition-colors"
                    title="Delete snapshot"
                  >
                    {deletingId === snap._id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Workspace History Below Snapshots */}
      <div className="rounded-xl border border-zinc-800 bg-[#111116] overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800 bg-[#15151c] flex items-center justify-between gap-4">
          <div>
            <h3 className="text-[17px] font-semibold text-white">Workspace History ({sandboxes.length})</h3>
            <p className="text-[14px] text-zinc-300 mt-0.5">
              Recent sandbox sessions eligible for creating reusable snapshots.
            </p>
          </div>
          <Link
            href={overviewHref}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1c1c24] hover:bg-[#252530] px-4 py-2 text-[14px] font-medium text-white transition-colors"
          >
            <span>Open Overview</span>
            <ArrowRight className="h-4 w-4 text-sky-300" />
          </Link>
        </div>

        {sandboxes.length === 0 ? (
          <div className="p-6 text-[14.5px] text-zinc-300">
            No workspace runs yet. Launch one from Overview to start creating snapshots.
          </div>
        ) : (
          <div className="divide-y divide-zinc-800">
            {sandboxes.slice(0, 15).map((sb) => {
              const isRunning = sb.status === "running";
              const wStyle = workloadStyle(sb.workloadType);
              return (
                <div
                  key={sb._id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#15161d] transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-[16px] font-semibold text-white truncate">{sb.name}</span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[12.5px] font-semibold ${
                          isRunning
                            ? "border-[#1f593f] bg-[#10291e] text-emerald-200"
                            : "border-zinc-700 bg-[#1c1c24] text-zinc-200"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isRunning ? "bg-emerald-400" : "bg-zinc-400"
                          }`}
                        />
                        {isRunning ? "Running" : sb.status === "terminated" ? "Stopped" : sb.status}
                      </span>
                      <span className={`rounded-md border px-2.5 py-0.5 text-[12.5px] font-medium ${wStyle.pillClass}`}>
                        {wStyle.label}
                      </span>
                      <span className="rounded-md border border-zinc-700 bg-[#18181f] px-2.5 py-0.5 text-[12.5px] font-medium text-zinc-200">
                        {sb.runtime === "vm" ? "MicroVM" : "Standard"}
                      </span>
                      <span className="text-[13.5px] text-zinc-300">
                        {sb.cpu} vCPU · {sb.memoryMiB >= 1024 ? `${sb.memoryMiB / 1024} GB` : `${sb.memoryMiB} MB`}
                      </span>
                    </div>
                    <div className="text-[13.5px] text-zinc-400">
                      Created {new Date(sb.createdAt).toLocaleString()}
                      {sb.terminationReason ? ` · ${sb.terminationReason}` : ""}
                    </div>
                  </div>

                  <Link
                    href={overviewHref}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1c1c24] hover:bg-[#252530] px-4 py-2 text-[13.5px] font-medium text-white shrink-0 self-start sm:self-center"
                  >
                    <span>Open in Studio</span>
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Subtle Neutral Toast */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-zinc-700 bg-[#18181f] px-4 py-3 text-[14.5px] font-medium text-white shadow-xl flex items-center gap-3">
          <span>{toastMsg}</span>
          <button type="button" onClick={() => setToastMsg(null)} className="text-zinc-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
