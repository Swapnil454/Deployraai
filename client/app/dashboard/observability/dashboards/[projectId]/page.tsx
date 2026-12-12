"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter, useParams } from "next/navigation";
import { Loader2, Plus, LayoutDashboard, Trash2, Search, ArrowUpRight, Layers } from "lucide-react";
import Link from "next/link";

export default function DashboardsListPage() {
  const params = useParams();
  const projectId = params?.projectId as string;
  const router = useRouter();

  const [dashboards, setDashboards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const fetchDashboards = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/custom-dashboards?projectId=${projectId}`, {
        credentials: "include"
      });
      if (res.ok) {
        const data = await res.json();
        setDashboards(data.dashboards || []);
      }
    } catch (err) {
      console.error("Failed to fetch dashboards:", err);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchDashboards();
  }, [fetchDashboards]);

  const handleCreateDashboard = async () => {
    try {
      setCreating(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/custom-dashboards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          projectId,
          name: "Untitled Dashboard",
          layout_json: [],
          widgets_json: []
        })
      });
      if (res.ok) {
        const data = await res.json();
        router.push(`/dashboard/observability/dashboards/${projectId}/${data.dashboard.id}`);
      }
    } catch (err) {
      console.error("Failed to create dashboard:", err);
      setCreating(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this dashboard?")) return;

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/custom-dashboards/${id}?projectId=${projectId}`, {
        method: "DELETE",
        credentials: "include"
      });
      if (res.ok) {
        setDashboards(prev => prev.filter(d => d.id !== id));
      }
    } catch (err) {
      console.error("Failed to delete dashboard:", err);
    }
  };

  const filteredDashboards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return dashboards;
    return dashboards.filter((d) => String(d.name || "").toLowerCase().includes(q));
  }, [dashboards, searchQuery]);

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-black flex items-center justify-center text-zinc-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-full bg-black text-white p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800/80 pb-6">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
              Custom Observability
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight flex items-center gap-3 mt-1.5">
              <span className="w-9 h-9 rounded-lg bg-[#18181b] border border-zinc-700/80 flex items-center justify-center shrink-0">
                <LayoutDashboard className="h-4 w-4 text-zinc-100" />
              </span>
              Custom Dashboards
            </h1>
            <p className="text-sm text-zinc-400 mt-1.5">
              Build drag-and-drop dashboards for your custom business metrics and SDK events
            </p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            {dashboards.length > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181b] border border-zinc-700/80 text-xs font-medium text-zinc-300">
                <Layers className="h-3.5 w-3.5 text-zinc-400" />
                {dashboards.length} {dashboards.length === 1 ? "Dashboard" : "Dashboards"}
              </span>
            )}
            <button
              onClick={handleCreateDashboard}
              disabled={creating}
              className="flex items-center gap-2 bg-white hover:bg-zinc-200 text-black px-4 py-2 text-sm font-semibold rounded-lg transition-colors shadow-sm disabled:opacity-60"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              New Dashboard
            </button>
          </div>
        </header>

        {dashboards.length > 0 && (
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter dashboards..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-lg bg-[#18181b] border border-zinc-700/80 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
            />
          </div>
        )}

        {dashboards.length === 0 ? (
          <div className="border border-dashed border-zinc-700/80 bg-[#18181b] rounded-2xl py-24 px-6 flex flex-col items-center justify-center text-center">
            <div className="h-14 w-14 rounded-2xl bg-[#202026] border border-zinc-700/80 flex items-center justify-center mb-5">
              <LayoutDashboard className="h-7 w-7 text-zinc-300" />
            </div>
            <h3 className="text-xl font-semibold text-white mb-2.5 tracking-tight">No dashboards yet</h3>
            <p className="text-sm text-zinc-400 max-w-md mb-7 leading-relaxed">
              Track user signups, revenue, or any custom business metric using{" "}
              <code className="bg-[#202026] text-zinc-200 px-2 py-0.5 rounded text-xs border border-zinc-700 font-mono">
                tracepilot.track()
              </code>{" "}
              and visualize it here.
            </p>
            <button
              onClick={handleCreateDashboard}
              disabled={creating}
              className="flex items-center gap-2 bg-white text-black hover:bg-zinc-200 px-5 py-2.5 text-sm font-semibold rounded-lg transition-colors shadow-sm disabled:opacity-60"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Create Dashboard
            </button>
          </div>
        ) : filteredDashboards.length === 0 ? (
          <div className="bg-[#18181b] border border-zinc-700/80 rounded-2xl py-16 text-center text-sm text-zinc-400">
            No dashboards matching &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredDashboards.map((dashboard) => {
              const hasWidgetsArr = Array.isArray(dashboard.widgets_json);
              const widgetCount = hasWidgetsArr ? dashboard.widgets_json.length : null;
              return (
                <Link
                  key={dashboard.id}
                  href={`/dashboard/observability/dashboards/${projectId}/${dashboard.id}`}
                  className="bg-[#18181b] border border-zinc-700/80 hover:border-zinc-500 rounded-2xl overflow-hidden flex flex-col group transition-colors"
                >
                  <div className="flex items-center justify-between px-5 py-4 bg-[#202026] border-b border-zinc-700/75">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-[#272730] border border-zinc-600/80 flex items-center justify-center">
                        <LayoutDashboard className="h-5 w-5 text-zinc-200 group-hover:text-white transition-colors" />
                      </div>
                      <span className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#18181b] border border-zinc-700/80 text-zinc-300">
                        {widgetCount !== null
                          ? `${widgetCount} ${widgetCount === 1 ? "widget" : "widgets"}`
                          : "Metrics Canvas"}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => handleDelete(e, dashboard.id)}
                        className="text-zinc-500 hover:text-red-400 p-2 rounded-lg hover:bg-red-500/10 transition-colors"
                        title="Delete dashboard"
                        aria-label="Delete dashboard"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <ArrowUpRight className="h-4 w-4 text-zinc-500 group-hover:text-white transition-colors" />
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="text-lg font-semibold text-white truncate group-hover:text-zinc-100 tracking-tight">
                        {dashboard.name}
                      </h3>
                      <p className="text-xs text-zinc-400 mt-1">
                        Interactive drag-and-drop metrics canvas
                      </p>
                    </div>
                    <div className="pt-3 border-t border-zinc-800/90 flex items-center justify-between text-xs text-zinc-400">
                      <span>Updated {new Date(dashboard.updated_at).toLocaleDateString()}</span>
                      <span className="text-zinc-300 font-medium group-hover:text-white transition-colors">
                        Open →
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
