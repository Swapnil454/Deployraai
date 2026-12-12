"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { appendWorkspaceQuery } from "../workspaceApi";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Loader2,
  RefreshCw,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Incident {
  id: string;
  cause: string;
  first_error_message: string | null;
  started_at: string;
  resolved_at: string | null;
  affected_checks: number;
  duration_seconds: number;
  status: "ongoing" | "degraded" | "resolved";
  monitor_id: string;
  monitor_url: string;
  http_method: string;
}

interface Pagination {
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
}

interface Totals {
  ongoing: number;
  degraded: number;
  resolved: number;
  grand: number;
}

type StatusFilter = "all" | "ongoing" | "degraded" | "resolved";

// ─── Constants ────────────────────────────────────────────────────────────────

const API = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/uptime-cron`;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDateTime(d: string) {
  return new Date(d).toLocaleString(undefined, {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
}

function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.host + (u.pathname.length > 30 ? u.pathname.slice(0, 30) + "…" : u.pathname);
  } catch { return url; }
}

function causeBadge(cause: string, errorMessage: string | null) {
  const label = errorMessage ?? cause.replace(/_/g, " ");
  const map: Record<string, string> = {
    bad_status_code: "bg-[#1a1112] text-red-300 border-[#361e20]",
    timeout: "bg-[#19140e] text-orange-300 border-[#332618]",
    connection_error: "bg-[#1a1112] text-rose-300 border-[#361e22]",
    slow_response: "bg-[#18150d] text-amber-300 border-[#332a17]",
  };
  const cls = map[cause] ?? "bg-[#242429] text-zinc-200 border-zinc-700/80";
  return (
    <span
      title={label}
      className={`inline-flex max-w-full items-center truncate rounded-md border px-2 py-0.5 font-mono text-[11.5px] font-medium ${cls}`}
    >
      <span className="truncate">{label}</span>
    </span>
  );
}

// ─── Pagination bar ───────────────────────────────────────────────────────────

function PaginationBar({ pagination, onChange }: { pagination: Pagination; onChange: (p: number) => void }) {
  const { page, total_pages, total, per_page } = pagination;
  const from = (page - 1) * per_page + 1;
  const to   = Math.min(page * per_page, total);
  return (
    <div className="flex items-center justify-between border-t border-zinc-700/75 bg-[#202025] px-5 py-3 text-[12px] text-zinc-400">
      <span className="tabular-nums">Showing {from}–{to} of {total} incidents</span>
      <div className="flex items-center gap-1">
        <button onClick={() => onChange(page - 1)} disabled={page <= 1}
          className="rounded-md border border-transparent p-1 text-zinc-300 transition hover:border-zinc-600 hover:bg-[#2a2a32] hover:text-white disabled:cursor-not-allowed disabled:opacity-30">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="px-2.5 font-medium tabular-nums text-zinc-200">{page} / {total_pages}</span>
        <button onClick={() => onChange(page + 1)} disabled={page >= total_pages}
          className="rounded-md border border-transparent p-1 text-zinc-300 transition hover:border-zinc-600 hover:bg-[#2a2a32] hover:text-white disabled:cursor-not-allowed disabled:opacity-30">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

function IncidentsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const workspaceId = searchParams?.get("workspace") || null;

  const [incidents, setIncidents]     = useState<Incident[]>([]);
  const [pagination, setPagination]   = useState<Pagination | null>(null);
  const [totals, setTotals]           = useState<Totals | null>(null);
  const [loading, setLoading]         = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage]               = useState(1);
  const [refreshing, setRefreshing]   = useState(false);

  const fetchIncidents = useCallback(async (pg = page, sf = statusFilter, silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const params = new URLSearchParams({ page: String(pg), per_page: "20", status: sf });
      const res = await fetch(appendWorkspaceQuery(`${API}/incidents?${params}`, workspaceId), { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load incidents");
      const data = await res.json();
      setIncidents(data.incidents);
      setPagination(data.pagination);
      if (data.totals) setTotals(data.totals);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, statusFilter, workspaceId]);

  useEffect(() => { fetchIncidents(page, statusFilter); }, [page, statusFilter, fetchIncidents]);

  // Auto-refresh ongoing incidents every 30s
  useEffect(() => {
    const id = setInterval(() => fetchIncidents(page, statusFilter, true), 30_000);
    return () => clearInterval(id);
  }, [page, statusFilter, fetchIncidents]);

  // No need for local ongoing/resolved counts — use API totals

  return (
    <main className="w-full flex-auto shrink-0 bg-black px-6 py-7 pb-16 text-zinc-100 lg:px-10">
      <div className="mx-auto w-full max-w-7xl">
        {/* ── Header ── */}
        <header className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
              Uptime Monitoring
            </p>
            <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-white">
              <span className="grid h-9 w-9 place-items-center rounded-lg border border-zinc-700/80 bg-[#18181b] text-zinc-100 shadow-sm">
                <AlertCircle className="h-4 w-4" />
              </span>
              <span>Incidents</span>
              {loading && <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />}
            </h1>
            <p className="mt-2 text-[13.5px] text-zinc-400">
              Track downtime events and slow response alerts across all monitors.
            </p>
          </div>
          <button
            onClick={() => fetchIncidents(page, statusFilter, true)}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-2 self-start rounded-lg border border-zinc-700/80 bg-[#18181b] px-3.5 text-[12.5px] font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:bg-[#242429] hover:text-white disabled:opacity-50 sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </header>

        {/* ── Solid KPI Boxes ── */}
        {totals && (
          <div
            className={`mt-5 grid grid-cols-2 gap-3 ${
              totals.degraded > 0 ? "sm:grid-cols-4" : "sm:grid-cols-3"
            }`}
          >
            <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] px-4 py-4 shadow-sm transition-colors hover:border-zinc-600">
              <div className="flex items-center gap-2 text-[11.5px] font-medium text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-zinc-400" />
                <span>Total Incidents</span>
              </div>
              <div className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-white">
                {totals.grand}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] px-4 py-4 shadow-sm transition-colors hover:border-zinc-600">
              <div className="flex items-center gap-2 text-[11.5px] font-medium text-zinc-300">
                <span className={`h-2 w-2 rounded-full ${totals.ongoing > 0 ? "bg-red-500 animate-pulse" : "bg-zinc-600"}`} />
                <span>Ongoing</span>
              </div>
              <div className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${totals.ongoing > 0 ? "text-red-400" : "text-zinc-400"}`}>
                {totals.ongoing}
              </div>
            </div>

            {totals.degraded > 0 && (
              <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] px-4 py-4 shadow-sm transition-colors hover:border-zinc-600">
                <div className="flex items-center gap-2 text-[11.5px] font-medium text-zinc-300">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  <span>Degraded</span>
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-amber-400">
                  {totals.degraded}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] px-4 py-4 shadow-sm transition-colors hover:border-zinc-600">
              <div className="flex items-center gap-2 text-[11.5px] font-medium text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Resolved</span>
              </div>
              <div className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-emerald-400">
                {totals.resolved}
              </div>
            </div>
          </div>
        )}

        {/* ── Filter Bar ── */}
        <div className="mt-5 mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-zinc-700/80 bg-[#18181b] p-0.5 text-[12.5px]">
            {(["all", "ongoing", "degraded", "resolved"] as StatusFilter[]).map(f => (
              <button
                key={f}
                id={`filter-${f}`}
                onClick={() => { setStatusFilter(f); setPage(1); }}
                className={`rounded-md px-3.5 py-1.5 font-medium capitalize transition-colors ${
                  statusFilter === f
                    ? "bg-[#26262e] text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 text-[12px] text-zinc-400 tabular-nums">
            <Filter className="h-3.5 w-3.5 text-zinc-500" />
            <span>
              {pagination ? `${pagination.total} incident${pagination.total !== 1 ? "s" : ""}` : ""}
            </span>
          </div>
        </div>

        {/* ── Solid Incidents Card ── */}
        <div className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
          <div className="overflow-x-auto">
            <div className="min-w-[880px]">
              {/* Table header */}
              <div className="grid grid-cols-[112px_minmax(180px,1.2fr)_minmax(180px,1.3fr)_165px_165px_124px_20px] items-center gap-4 border-b border-zinc-700/75 bg-[#202025] px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <span>Status</span>
                <span>Monitor</span>
                <span>Root Cause</span>
                <span>Started</span>
                <span>Resolved</span>
                <span>Duration</span>
                <span />
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-20">
                  <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
                </div>
              ) : incidents.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2.5 py-20 text-zinc-500">
                  <CheckCircle2 className="h-8 w-8 text-zinc-600" />
                  <p className="text-[14px] font-medium text-zinc-200">No incidents found</p>
                  <p className="text-[12.5px] text-zinc-400">All monitors are operating normally.</p>
                </div>
              ) : (
                <div className="divide-y divide-zinc-800/90">
                  {incidents.map(incident => (
                    <div
                      key={incident.id}
                      onClick={() => router.push(appendWorkspaceQuery(`/dashboard/uptime-cron/incidents/${incident.id}`, workspaceId))}
                      className="group grid cursor-pointer grid-cols-[112px_minmax(180px,1.2fr)_minmax(180px,1.3fr)_165px_165px_124px_20px] items-center gap-4 px-5 py-3.5 text-[13px] transition-colors hover:bg-[#1f1f24]"
                    >
                      {/* Status */}
                      <div>
                        {incident.status === "ongoing" ? (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#361b1e] bg-[#180e10] px-2 py-0.5 text-[11.5px] font-medium text-red-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                            Ongoing
                          </span>
                        ) : incident.status === "degraded" ? (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#332917] bg-[#19150d] px-2 py-0.5 text-[11.5px] font-medium text-amber-400">
                            <AlertCircle className="h-3 w-3" />
                            Degraded
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#1a3326] bg-[#0e1a14] px-2 py-0.5 text-[11.5px] font-medium text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            Resolved
                          </span>
                        )}
                      </div>

                      {/* Monitor */}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 truncate">
                          <span className="shrink-0 rounded border border-zinc-700/80 bg-[#242429] px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-300">
                            {incident.http_method}
                          </span>
                          <span
                            className="truncate font-mono text-[12.5px] font-medium text-zinc-200 group-hover:text-white transition-colors"
                            title={incident.monitor_url}
                          >
                            {shortUrl(incident.monitor_url)}
                          </span>
                        </div>
                      </div>

                      {/* Root cause */}
                      <div className="min-w-0">{causeBadge(incident.cause, incident.first_error_message)}</div>

                      {/* Started */}
                      <div className="text-[12px] text-zinc-400 tabular-nums">
                        {formatDateTime(incident.started_at)}
                      </div>

                      {/* Resolved */}
                      <div className="text-[12px] text-zinc-500 tabular-nums">
                        {incident.resolved_at ? formatDateTime(incident.resolved_at) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </div>

                      {/* Duration */}
                      <div className="flex items-center gap-1.5 whitespace-nowrap text-[12px] text-zinc-300 tabular-nums">
                        <Clock className="h-3 w-3 shrink-0 text-zinc-600" />
                        <span>{formatDuration(incident.duration_seconds)}</span>
                      </div>

                      {/* Arrow */}
                      <ChevronRight className="h-4 w-4 text-zinc-600 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-300" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {pagination && pagination.total_pages > 1 && (
            <PaginationBar pagination={pagination} onChange={(p) => setPage(p)} />
          )}
        </div>
      </div>
    </main>
  );
}

export default function IncidentsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <IncidentsPageInner />
    </Suspense>
  );
}
