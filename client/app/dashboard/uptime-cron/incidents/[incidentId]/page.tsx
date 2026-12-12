"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { appendWorkspaceQuery } from "../../workspaceApi";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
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
  status: "ongoing" | "resolved";
  monitor_id: string;
  monitor_url: string;
  http_method: string;
  monitor_type: string;
  request_headers: Array<{ key: string; value: string }> | null;
  interval_seconds: number;
}

interface ActivityEntry {
  id: string;
  event_type: string;
  message: string | null;
  status_code: number | null;
  response_time_ms: number | null;
  location: string;
  occurred_at: string;
  response_headers_snapshot: Record<string, string> | null;
}

interface DetailData {
  incident: Incident;
  activity: ActivityEntry[];
  response_headers: Record<string, string>;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const API = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/uptime-cron`;

const EVENT_META: Record<
  string,
  { label: string; color: string; tone: "danger" | "warning" | "success" }
> = {
  failure_detected:  { label: "Failure detected",        color: "text-red-400",     tone: "danger" },
  failure_confirmed: { label: "Failure confirmed",       color: "text-red-400",     tone: "danger" },
  resolved:          { label: "Incident resolved",       color: "text-emerald-400", tone: "success" },
  slow_detected:     { label: "Slow response detected",  color: "text-amber-400",   tone: "warning" },
  slow_confirmed:    { label: "Slow response confirmed", color: "text-amber-400",   tone: "warning" },
  slow_resolved:     { label: "Speed restored",          color: "text-emerald-400", tone: "success" },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDateTime(d: string) {
  return new Date(d).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${h}h ${m}m ${s}s`;
}

function causeAccent(cause: string): string {
  if (cause === "slow_response") return "border-l-amber-500 border-[#332917] bg-[#14110b] text-amber-200";
  if (cause === "timeout") return "border-l-amber-500 border-[#332617] bg-[#14100b] text-amber-200";
  return "border-l-red-500 border-[#361b1e] bg-[#140d0e] text-red-200";
}

function formatLocationName(loc: string | null | undefined): string {
  if (!loc || loc === "default") return "Default Region";
  return loc;
}

// ─── Live Timer ───────────────────────────────────────────────────────────────

function LiveDuration({
  startedAt,
  resolvedAt,
  fallbackSeconds,
}: {
  startedAt: string;
  resolvedAt: string | null;
  fallbackSeconds: number;
}) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    if (resolvedAt) return;
    const initId = setTimeout(() => setNowMs(Date.now()), 0);
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearTimeout(initId);
      clearInterval(id);
    };
  }, [resolvedAt]);

  if (resolvedAt) {
    const sec = Math.floor(
      (new Date(resolvedAt).getTime() - new Date(startedAt).getTime()) / 1000
    );
    return <>{formatDuration(sec)}</>;
  }

  const sec =
    nowMs !== null
      ? Math.floor((nowMs - new Date(startedAt).getTime()) / 1000)
      : fallbackSeconds;
  return <>{formatDuration(sec)}</>;
}

// ─── Response Panel ───────────────────────────────────────────────────────────

function ResponsePanel({
  url,
  method,
  monitorType,
  headers,
}: {
  url: string;
  method: string;
  monitorType?: string;
  headers: Record<string, string>;
}) {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedHeaders, setCopiedHeaders] = useState(false);

  const copyHeaders = () => {
    navigator.clipboard.writeText(JSON.stringify(headers, null, 2));
    setCopiedHeaders(true);
    setTimeout(() => setCopiedHeaders(false), 1800);
  };

  const copyUrl = () => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  const protocolLabel =
    monitorType && !["http", "api", "keyword"].includes(monitorType)
      ? monitorType.toUpperCase()
      : method;

  return (
    <div className="space-y-5">
      {/* Request card */}
      <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
        <div className="border-b border-zinc-700/75 bg-[#202025] px-4 py-3">
          <h3 className="text-[13px] font-semibold text-white">Request</h3>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 rounded-lg border border-zinc-700/80 bg-[#111114] px-3 py-2 text-xs font-mono">
            <span className="shrink-0 rounded border border-zinc-700/80 bg-[#242429] px-2 py-0.5 text-[11px] font-semibold text-zinc-200">
              {protocolLabel}
            </span>
            <span className="min-w-0 flex-1 truncate text-zinc-200" title={url}>
              {url}
            </span>
            <button
              type="button"
              onClick={copyUrl}
              title="Copy target"
              className="shrink-0 rounded p-1 text-zinc-400 transition-colors hover:bg-[#242429] hover:text-zinc-100"
            >
              {copiedUrl ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Response Headers card */}
      <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
        <div className="flex items-center justify-between border-b border-zinc-700/75 bg-[#202025] px-4 py-3">
          <h3 className="text-[13px] font-semibold text-white">Response Headers</h3>
          {Object.keys(headers).length > 0 && (
            <button
              type="button"
              onClick={copyHeaders}
              className="inline-flex items-center gap-1 rounded border border-zinc-700/80 bg-[#242429] px-2 py-0.5 text-[11px] font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white"
            >
              {copiedHeaders ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {copiedHeaders ? "Copied" : "Copy"}
            </button>
          )}
        </div>
        <div className="p-4">
          {Object.keys(headers).length === 0 ? (
            <p className="text-[12.5px] text-zinc-400">
              No response headers were captured for this check.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto rounded-lg border border-zinc-700/80 bg-[#111114] p-3">
              <pre className="whitespace-pre-wrap break-all font-mono text-[11px] leading-5 text-zinc-300">
                {JSON.stringify(headers, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

function IncidentDetailPageInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const workspaceId = searchParams?.get("workspace") || null;
  const incidentId = params.incidentId as string;

  const [data, setData] = useState<DetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch(
        appendWorkspaceQuery(`${API}/incidents/${incidentId}`, workspaceId),
        { credentials: "include" }
      );
      if (!res.ok) throw new Error("Incident not found");
      setData(await res.json());
      setError(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load incident");
    } finally {
      setRefreshing(false);
    }
  }, [incidentId, workspaceId]);

  useEffect(() => {
    let active = true;
    fetch(appendWorkspaceQuery(`${API}/incidents/${incidentId}`, workspaceId), {
      credentials: "include",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Incident not found");
        return (await res.json()) as DetailData;
      })
      .then((json) => {
        if (!active) return;
        setData(json);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : "Failed to load incident");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [incidentId, workspaceId]);

  // Auto-refresh ongoing incidents every 30s
  useEffect(() => {
    if (!data || data.incident.resolved_at) return;
    const id = setInterval(() => void handleRefresh(), 30_000);
    return () => clearInterval(id);
  }, [data, handleRefresh]);

  if (loading) {
    return (
      <div className="flex w-full flex-auto shrink-0 items-center justify-center bg-black">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex w-full flex-auto shrink-0 flex-col items-center justify-center gap-4 bg-black px-6 text-zinc-400">
        <AlertCircle className="h-9 w-9 text-red-400" />
        <p className="text-[13.5px] text-zinc-300">{error ?? "Incident not found"}</p>
        <Link
          href={appendWorkspaceQuery("/dashboard/uptime-cron/incidents", workspaceId)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-[#18181b] px-4 text-[13px] font-medium text-zinc-200 hover:bg-[#242429]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to incidents
        </Link>
      </div>
    );
  }

  const { incident, activity, response_headers } = data;
  const isOngoing = incident.status === "ongoing";
  const protocolLabel = ["http", "api", "keyword"].includes(incident.monitor_type)
    ? incident.http_method
    : incident.monitor_type.toUpperCase();

  const distinctRegions = Array.from(
    new Set(activity.map((a) => formatLocationName(a.location)))
  );
  const regions = distinctRegions.length > 0 ? distinctRegions : ["Default Region"];

  return (
    <main className="w-full min-w-0 flex-auto shrink-0 bg-black px-6 py-7 pb-16 text-zinc-100 lg:px-10">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        {/* ── Header ── */}
        <div>
          <Link
            href={appendWorkspaceQuery("/dashboard/uptime-cron/incidents", workspaceId)}
            className="mb-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-zinc-400 transition-colors hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to incidents</span>
          </Link>

          <header className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-6 md:flex-row md:items-end">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {isOngoing ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#361b1e] bg-[#180e10] px-2.5 py-0.5 text-[11.5px] font-medium text-red-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                    Ongoing Incident
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#1a3326] bg-[#0e1a14] px-2.5 py-0.5 text-[11.5px] font-medium text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" />
                    Resolved Incident
                  </span>
                )}
                <span className="rounded border border-zinc-700/80 bg-[#242429] px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-200">
                  {protocolLabel}
                </span>
              </div>

              <h1 className="break-all text-2xl font-semibold tracking-tight text-white">
                {incident.monitor_url}
              </h1>

              <p className="flex flex-wrap items-center gap-2 text-[13px] text-zinc-400">
                <span>Started {formatDateTime(incident.started_at)}</span>
                {incident.resolved_at && (
                  <>
                    <span className="text-zinc-600">&middot;</span>
                    <span>Resolved {formatDateTime(incident.resolved_at)}</span>
                  </>
                )}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-[#18181b] px-3.5 text-[13px] font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:bg-[#242429] hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
              <Link
                href={appendWorkspaceQuery(
                  `/dashboard/uptime-cron/monitoring/${incident.monitor_id}`,
                  workspaceId
                )}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-4 text-[13px] font-semibold text-black transition-colors hover:bg-zinc-200"
              >
                <span>Go to monitor</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </header>
        </div>

        {/* ── Body ── */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* Left column */}
          <div className="min-w-0 space-y-5">
            {/* Root cause card */}
            <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-700/75 bg-[#202025] px-5 py-3">
                <h2 className="text-[13.5px] font-semibold text-white">Root cause</h2>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700/80 bg-[#242429] px-2.5 py-0.5 text-[11px] font-medium text-zinc-200">
                  <Globe className="h-3 w-3 text-zinc-400" />
                  {regions[0]}
                </span>
              </div>
              <div className="p-5">
                <div
                  className={`rounded-lg border border-l-2 px-4 py-3 text-[13px] leading-relaxed break-words ${causeAccent(
                    incident.cause
                  )}`}
                >
                  {incident.first_error_message ?? incident.cause.replace(/_/g, " ")}
                </div>
              </div>
            </section>

            {/* Key metrics grid */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] p-4 shadow-sm">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Status
                </p>
                <p
                  className={`mt-1.5 text-lg font-semibold ${
                    isOngoing ? "text-red-400" : "text-emerald-400"
                  }`}
                >
                  {isOngoing ? "Ongoing" : "Resolved"}
                </p>
                <p className="mt-1 text-[12px] text-zinc-400">
                  Since {formatDateTime(incident.started_at)}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] p-4 shadow-sm">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Duration
                </p>
                <p className="mt-1.5 text-lg font-semibold tabular-nums text-white">
                  <LiveDuration
                    startedAt={incident.started_at}
                    resolvedAt={incident.resolved_at}
                    fallbackSeconds={incident.duration_seconds}
                  />
                </p>
                <p className="mt-1 text-[12px] text-zinc-400">
                  {incident.affected_checks} failed check{incident.affected_checks !== 1 ? "s" : ""}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] p-4 shadow-sm">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Affected Region
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {regions.map((region) => (
                    <span
                      key={region}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] font-medium ${
                        isOngoing
                          ? "border-[#361b1e] bg-[#180e10] text-red-300"
                          : "border-[#1a3326] bg-[#0e1a14] text-emerald-300"
                      }`}
                    >
                      {isOngoing ? (
                        <AlertCircle className="h-3.5 w-3.5 text-red-400" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      )}
                      {region}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Activity log */}
            <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
              <div className="flex items-center justify-between border-b border-zinc-700/75 bg-[#202025] px-5 py-3">
                <h2 className="text-[13.5px] font-semibold text-white">Activity log</h2>
                <span className="text-[11.5px] text-zinc-400 tabular-nums">
                  {activity.length} {activity.length === 1 ? "entry" : "entries"}
                </span>
              </div>

              {activity.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-zinc-400">
                  No activity recorded yet.
                </div>
              ) : (
                <div className="divide-y divide-zinc-800/90">
                  {activity.map((entry) => {
                    const meta = EVENT_META[entry.event_type] ?? {
                      label: entry.event_type.replace(/_/g, " "),
                      color: "text-zinc-300",
                      tone: "warning" as const,
                    };
                    return (
                      <div
                        key={entry.id}
                        className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="mt-0.5 shrink-0">
                            {meta.tone === "success" ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            ) : meta.tone === "warning" ? (
                              <AlertTriangle className="h-4 w-4 text-amber-400" />
                            ) : (
                              <AlertCircle className="h-4 w-4 text-red-400" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`text-[13px] font-semibold ${meta.color}`}>
                                {meta.label}
                              </span>
                              {entry.status_code !== null && (
                                <span className="rounded border border-zinc-700/80 bg-[#242429] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-zinc-200">
                                  HTTP {entry.status_code}
                                </span>
                              )}
                              {entry.response_time_ms !== null && (
                                <span className="font-mono text-[11.5px] text-zinc-400 tabular-nums">
                                  {entry.response_time_ms} ms
                                </span>
                              )}
                            </div>
                            {entry.message && (
                              <p className="mt-1 break-words text-[12px] leading-relaxed text-zinc-400">
                                {entry.message}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 pl-7 text-[11.5px] text-zinc-500 tabular-nums sm:pl-0 sm:text-right">
                          {formatDateTime(entry.occurred_at)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right column — Request + Response + Stats */}
          <div className="min-w-0 space-y-5">
            <ResponsePanel
              url={incident.monitor_url}
              method={incident.http_method}
              monitorType={incident.monitor_type}
              headers={response_headers}
            />

            <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
              <div className="border-b border-zinc-700/75 bg-[#202025] px-4 py-3">
                <h3 className="text-[13px] font-semibold text-white">Stats</h3>
              </div>
              <div className="divide-y divide-zinc-800/90 px-4 text-[13px]">
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-zinc-400">Failed checks</span>
                  <span className="font-semibold text-red-400 tabular-nums">
                    {incident.affected_checks}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-zinc-400">Check interval</span>
                  <span className="font-mono text-zinc-200 tabular-nums">
                    {incident.interval_seconds < 60
                      ? `${incident.interval_seconds}s`
                      : `${incident.interval_seconds / 60}m`}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-zinc-400">Activity entries</span>
                  <span className="font-mono text-zinc-200 tabular-nums">
                    {activity.length}
                  </span>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function IncidentDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <IncidentDetailPageInner />
    </Suspense>
  );
}
