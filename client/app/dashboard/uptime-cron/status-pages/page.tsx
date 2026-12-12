"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ExternalLink, Plus, Activity, Settings, Loader2, Check, X } from "lucide-react";
import { appendWorkspaceQuery, hasWorkspacePermission, notifyWorkspacesUpdated } from "../workspaceApi";

interface StatusPage {
  id: string;
  title: string;
  slug: string;
  is_public: boolean;
  publish_status?: "draft" | "pending_approval" | "published" | "rejected";
  monitors: any[];
}

function StatusPagesListInner() {
  const searchParams = useSearchParams();
  const workspaceId = searchParams?.get("workspace") || null;

  const [pages, setPages] = useState<StatusPage[]>([]);
  const [workspaceRole, setWorkspaceRole] = useState<string>("owner");
  const [workspaceTeamName, setWorkspaceTeamName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const canEdit = hasWorkspacePermission(workspaceRole, "editor");
  const canAdmin = hasWorkspacePermission(workspaceRole, "admin");
  const API = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/uptime-cron`;

  const handleDecision = async (pageId: string, action: "approve" | "reject") => {
    setDecidingId(pageId);
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/status-pages/${pageId}/publish-decision`, workspaceId), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to update publish status");
      setPages((prev) =>
        prev.map((p) => (p.id === pageId ? { ...p, ...data.status_page } : p))
      );
      notifyWorkspacesUpdated();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to update publish status");
    } finally {
      setDecidingId(null);
    }
  };

  useEffect(() => {
    let active = true;
    fetch(appendWorkspaceQuery(`${API}/status-pages`, workspaceId), { credentials: "include" })
      .then(res => res.ok ? res.json() : Promise.reject(new Error("Failed to load status pages")))
      .then(data => {
        if (active) {
          setPages(data.status_pages || []);
          if (data.workspace_role) setWorkspaceRole(data.workspace_role);
          setWorkspaceTeamName(data.workspace_team_name || null);
          setError(null);
        }
      })
      .catch(e => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [API, workspaceId]);

  return (
    <main className="min-h-full bg-black px-6 py-7 pb-16 text-zinc-100 lg:px-10">
      <div className="mx-auto w-full max-w-7xl">
        <header className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
              {workspaceTeamName ? `Uptime Cron Job (${workspaceTeamName}) · ${workspaceRole}` : "Uptime Monitoring"}
            </p>
            <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-white">
              <span className="grid h-9 w-9 place-items-center rounded-lg border border-zinc-700/80 bg-[#18181b] text-zinc-100 shadow-sm">
                <Activity className="h-4 w-4" />
              </span>
              <span>Status pages</span>
            </h1>
            <p className="mt-2 text-[13.5px] text-zinc-400">Share service availability with your customers.</p>
          </div>
          {canEdit && (
            <Link href={appendWorkspaceQuery("/dashboard/uptime-cron/status-pages/new", workspaceId)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-4 text-[13px] font-semibold text-black shadow-sm transition-colors hover:bg-zinc-200">
              <Plus className="h-3.5 w-3.5" />
              Create status page
            </Link>
          )}
        </header>

        <section className="mt-6">
          {loading ? (
            <div className="flex min-h-64 items-center justify-center">
              <Loader2 className="w-7 h-7 text-zinc-500 animate-spin" />
            </div>
          ) : error ? (
            <div className="flex min-h-64 items-center justify-center rounded-xl border border-[#361b1e] bg-[#140e0f] text-[13px] text-red-400">
              {error}
            </div>
          ) : pages.length === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center rounded-xl border border-zinc-700/75 bg-[#18181b] p-8 text-center shadow-sm">
              <span className="grid h-12 w-12 place-items-center rounded-xl border border-zinc-700 bg-[#242429] text-zinc-200 mb-4">
                <Activity className="h-5 w-5" />
              </span>
              <h2 className="text-lg font-semibold text-white mb-1.5">Status pages is ready when you are</h2>
              <p className="text-zinc-400 text-[13px] mb-5 max-w-sm">Create a public or private status page to keep your users informed during incidents and maintenance.</p>
              {canEdit && (
                <Link href={appendWorkspaceQuery("/dashboard/uptime-cron/status-pages/new", workspaceId)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-4 text-[13px] font-semibold text-black transition-colors hover:bg-zinc-200">
                  <Plus className="h-3.5 w-3.5" />
                  Create status page
                </Link>
              )}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {pages.map((page) => (
                <div key={page.id} className="flex flex-col rounded-xl border border-zinc-700/75 bg-[#18181b] p-5 shadow-sm transition-colors hover:border-zinc-600">
                  <div className="flex justify-between items-start mb-4 gap-2">
                    <h3 className="font-bold text-lg text-white truncate pr-2">{page.title}</h3>
                    {page.is_public ? (
                      <span className="shrink-0 text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">
                        Public
                      </span>
                    ) : page.publish_status === "pending_approval" ? (
                      <span className="shrink-0 text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                        Pending Approval
                      </span>
                    ) : page.publish_status === "rejected" ? (
                      <span className="shrink-0 text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-red-500/20 text-red-400">
                        Publish Rejected
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-zinc-700 text-zinc-300">
                        Draft (Private)
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-zinc-400 mb-6 flex-1">
                    {page.monitors.length} monitor{page.monitors.length !== 1 ? 's' : ''} connected
                  </p>

                  {canAdmin && page.publish_status === "pending_approval" && (
                    <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2">
                      <span className="text-[11px] font-medium text-amber-200">Publish requested</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={decidingId === page.id}
                          onClick={() => handleDecision(page.id, "reject")}
                          className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-[11px] font-semibold text-zinc-300 hover:bg-zinc-700 disabled:opacity-50"
                        >
                          <X className="h-3 w-3" /> Reject
                        </button>
                        <button
                          type="button"
                          disabled={decidingId === page.id}
                          onClick={() => handleDecision(page.id, "approve")}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          <Check className="h-3 w-3" /> Approve &amp; Publish
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2 mt-auto pt-4 border-t border-zinc-800/90">
                    <Link href={appendWorkspaceQuery(`/dashboard/uptime-cron/status-pages/${page.id}`, workspaceId)}
                      className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-zinc-700/80 bg-[#242429] px-3 py-2 text-xs font-semibold text-zinc-100 transition-colors hover:border-zinc-600 hover:bg-[#2c2c33]">
                      <Settings className="w-3.5 h-3.5" />
                      {canEdit ? "Manage" : "View details"}
                    </Link>
                    <Link href={`/status-page/${page.slug}`} target="_blank" rel="noreferrer"
                      className="flex items-center justify-center gap-2 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-black transition-colors hover:bg-zinc-200">
                      View <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function StatusPagesList() {
  return (
    <Suspense fallback={<div className="min-h-full bg-black" />}>
      <StatusPagesListInner />
    </Suspense>
  );
}
