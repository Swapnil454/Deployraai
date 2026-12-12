"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { appendWorkspaceQuery, hasWorkspacePermission } from "../../workspaceApi";
import {
  Activity,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Filter,
  Loader2,
  Pause,
  Play,
  Trash2,
  TrendingDown,
  TrendingUp,
  XCircle,
  Settings,
  RefreshCw,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Monitor {
  id: string;
  url: string;
  monitor_type: "http" | "keyword" | "ping" | "port" | "heartbeat" | "dns" | "api" | "udp";
  target_host: string | null;
  target_port: number | null;
  connect_timeout: number | null;
  packet_count: number | null;
  packet_timeout: number | null;
  status: "up" | "down" | "paused" | "pending";
  is_paused: boolean;
  interval_seconds: number;
  http_method: string;
  last_checked_at: string | null;
  heartbeat_token: string | null;
  grace_period_seconds: number | null;
  last_ping_at: string | null;
  next_expected_at: string | null;
  created_at: string;
  group_name: string | null;
  dns_hostname: string | null;
  dns_record_type: string | null;
  dns_expected_values: string[] | null;
  dns_match_mode: string | null;
  dns_resolver_mode: string | null;
  dns_custom_resolver_ip: string | null;
  udp_probe_type?: string | null;
  under_maintenance?: boolean;
}

interface Check {
  checked_at: string;
  success: boolean;
  is_slow: boolean;
  status_code: number | null;
  response_time_ms: number;
  latency_us?: number | null;
  error_message: string | null;
  suppressed_by_window_id?: string | null;
}

interface Pagination { total: number; page: number; per_page: number; total_pages: number; }

interface Incident {
  id: string;
  started_at: string;
  resolved_at: string | null;
  cause: string;
  first_error_message: string | null;
}

interface Summary {
  "24h": { uptime_pct: string | null; avg_ms: number | null; min_ms: number | null; max_ms: number | null; incident_count: number; total_checks: number };
  "7d":  { uptime_pct: string | null; incident_count: number; avg_ms: number | null };
  "30d": { uptime_pct: string | null; incident_count: number; avg_ms: number | null };
}

interface DashboardData {
  monitor: Monitor;
  checks: Check[];       // chart data — last 30d, newest first
  incidents: Incident[];
  summary: Summary;
  up_since: string | null;
  mtbf_hours: number | null;
}

type ChartWindow = "1h" | "3h" | "6h" | "12h";
type CheckFilter = "all" | "up" | "down";

// ─── Constants ────────────────────────────────────────────────────────────────

const API = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/uptime-cron`;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatInterval(s: number) {
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${s / 60}m`;
  return `${s / 3600}h`;
}

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return "Never";
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diff < 10) return "Just now";
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ${diff % 60}s ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function uptimeSinceDuration(dateStr: string | null): string {
  if (!dateStr) return "—";
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  const d = Math.floor(diff / 86400);
  const h = Math.floor((diff % 86400) / 3600);
  const m = Math.floor((diff % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function uptimePctColor(pct: string | null) {
  if (pct === null) return "text-zinc-400";
  const n = Number(pct);
  if (n >= 99.9) return "text-emerald-400";
  if (n >= 95) return "text-yellow-400";
  return "text-red-400";
}

function mtbfDisplay(hours: number | null): string {
  if (hours === null) return "—";
  if (hours >= 720) return `${Math.round(hours / 720)}mo`;
  if (hours >= 24) return `${Math.round(hours / 24)}d`;
  return `${hours}h`;
}

function formatCheckLatency(ms: number, us?: number | null): string {
  if (us != null && us > 0) {
    if (us < 1000) return `${us} µs`;
    if (us < 10000) return `${(us / 1000).toFixed(2)} ms`;
  }
  if (ms === 0) return "< 1 ms";
  return `${ms} ms`;
}

function causeBadge(cause: string) {
  const map: Record<string, { label: string; cls: string }> = {
    bad_status_code:  { label: "Bad Status",       cls: "bg-red-500/20 text-red-300 border border-red-500/20" },
    timeout:          { label: "Timeout",           cls: "bg-orange-500/20 text-orange-300 border border-orange-500/20" },
    connection_error: { label: "Connection Error",  cls: "bg-rose-500/20 text-rose-300 border border-rose-500/20" },
    slow_response:    { label: "⚠ Slow Response",   cls: "bg-amber-500/20 text-amber-300 border border-amber-500/20" },
    VALUE_MISMATCH:   { label: "Value Mismatch",    cls: "bg-orange-500/20 text-orange-300 border border-orange-500/20" },
    NXDOMAIN:         { label: "NXDOMAIN",          cls: "bg-rose-500/20 text-rose-300 border border-rose-500/20" },
    ENODATA:          { label: "ENODATA",           cls: "bg-rose-500/20 text-rose-300 border border-rose-500/20" },
    SERVFAIL:         { label: "SERVFAIL",          cls: "bg-red-500/20 text-red-300 border border-red-500/20" },
  };
  const entry = map[cause] ?? { label: cause, cls: "bg-zinc-700/50 text-zinc-300 border border-zinc-600" };
  return <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${entry.cls}`}>{entry.label}</span>;
}

function formatDateTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString(undefined, {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}

function incidentDuration(start: string, end: string | null): string {
  const diffMs = (end ? new Date(end) : new Date()).getTime() - new Date(start).getTime();
  const s = Math.floor(diffMs / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

// ─── Delete Modal ─────────────────────────────────────────────────────────────

function DeleteModal({ url, onConfirm, onCancel, loading }: {
  url: string; onConfirm: () => void; onCancel: () => void; loading: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative w-full max-w-md rounded-xl border border-zinc-700/80 bg-[#18181b] p-6 shadow-2xl">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15">
          <Trash2 className="h-6 w-6 text-red-400" />
        </div>
        <h2 className="text-lg font-bold text-white">Delete monitor</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Permanently delete <span className="font-semibold text-white">{url}</span> and all its history? This cannot be undone.
        </p>
        <div className="mt-6 flex gap-3">
          <button onClick={onCancel} disabled={loading}
            className="flex-1 rounded-lg border border-zinc-700 py-2.5 text-sm font-semibold text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50">
            Cancel
          </button>
          <button onClick={onConfirm} disabled={loading}
            className="flex-1 rounded-lg bg-red-600 py-2.5 text-sm font-semibold text-white transition hover:bg-red-500 disabled:opacity-50">
            {loading ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "Delete monitor"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── 24-hour Uptime Bar ────────────────────────────────────────────────────────

function UptimeBar({ checks }: { checks: Check[] }) {
  const now = Date.now();
  const cutoff = now - 12 * 3600 * 1000;
  const recent = checks.filter((c) => new Date(c.checked_at).getTime() >= cutoff);
  const BUCKETS = 24;
  const bucketMs = (12 * 3600 * 1000) / BUCKETS;
  const buckets = Array.from({ length: BUCKETS }, (_, i) => {
    const start = cutoff + i * bucketMs;
    const end = start + bucketMs;
    const inBucket = recent.filter((c) => { const t = new Date(c.checked_at).getTime(); return t >= start && t < end; });
    if (inBucket.length === 0) return null;
    return inBucket.every((c) => c.success);
  });

  return (
    <div className="flex items-end gap-[2px]" style={{ height: 30 }}>
      {buckets.map((ok, i) => (
        <div key={i}
          className={`flex-1 rounded-[2px] transition-all duration-200 hover:scale-y-110 origin-bottom ${
            ok === null
              ? "bg-zinc-700/70"
              : ok
                ? "bg-gradient-to-t from-emerald-600 to-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.28)]"
                : "bg-gradient-to-t from-red-600 to-red-400 shadow-[0_0_8px_rgba(239,68,68,0.3)]"
          }`}
          style={{ height: ok === null ? "36%" : ok ? "100%" : "72%" }}
          title={ok === null ? "No data" : ok ? "All checks passed" : "Downtime detected"} />
      ))}
    </div>
  );
}

// ─── Response Time Chart ──────────────────────────────────────────────────────

function buildMonotoneSplinePath(xs: number[], ys: number[]): string {
  const n = xs.length;
  if (n === 0) return "";
  if (n === 1) return `M ${xs[0].toFixed(2)},${ys[0].toFixed(2)}`;
  if (n === 2) return `M ${xs[0].toFixed(2)},${ys[0].toFixed(2)} L ${xs[1].toFixed(2)},${ys[1].toFixed(2)}`;

  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const d = xs[i + 1] - xs[i];
    dx.push(d);
    slope.push(d > 0.0001 ? (ys[i + 1] - ys[i]) / d : 0);
  }

  // Fritsch-Carlson monotone cubic tangents prevent overshoot below 0 ms on sharp latency spikes
  const m: number[] = new Array(n).fill(0);
  m[0] = slope[0];
  m[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      m[i] = 0;
    } else {
      m[i] = (slope[i - 1] + slope[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slope[i]) < 1e-6) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const alpha = m[i] / slope[i];
    const beta = m[i + 1] / slope[i];
    const h = Math.hypot(alpha, beta);
    if (h > 3) {
      const tau = 3 / h;
      m[i] = tau * alpha * slope[i];
      m[i + 1] = tau * beta * slope[i];
    }
  }

  let d = `M ${xs[0].toFixed(2)},${ys[0].toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const step = dx[i] / 3;
    const cx1 = xs[i] + step;
    const cy1 = ys[i] + m[i] * step;
    const cx2 = xs[i + 1] - step;
    const cy2 = ys[i + 1] - m[i + 1] * step;
    d += ` C ${cx1.toFixed(2)},${cy1.toFixed(2)} ${cx2.toFixed(2)},${cy2.toFixed(2)} ${xs[i + 1].toFixed(2)},${ys[i + 1].toFixed(2)}`;
  }
  return d;
}

function ResponseTimeChart({ checks, windowH, incidents }: { checks: Check[]; windowH: ChartWindow; incidents: Incident[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const plotRef = useRef<HTMLDivElement>(null);

  const windowMs: Record<ChartWindow, number> = {
    "1h":  1 * 3600_000,
    "3h":  3 * 3600_000,
    "6h":  6 * 3600_000,
    "12h": 12 * 3600_000,
  };
  const cutoff = Date.now() - windowMs[windowH];
  const pts = [...checks].filter((c) => new Date(c.checked_at).getTime() >= cutoff).reverse();

  // Safety net: if a check's timestamp falls inside an open (unresolved) incident window,
  // treat it as a failure regardless of the success field value.
  const isInsideOpenIncident = (checkedAtMs: number): boolean =>
    incidents.some((inc) => {
      if (inc.resolved_at) return false;
      return checkedAtMs >= new Date(inc.started_at).getTime();
    });

  if (pts.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-zinc-600">
        No data in this time window
      </div>
    );
  }

  const W = 1200, H = 200, PADX = 14, PADY = 18;
  const times = pts.map((c) => new Date(c.checked_at).getTime());
  const rtms  = pts.map((c) => c.response_time_ms);
  const tMin  = Math.min(...times), tMax = Math.max(...times);
  const rMax  = Math.max(...rtms) * 1.18 || 1;

  const tx = (t: number) => tMax === tMin ? W / 2 : PADX + ((t - tMin) / (tMax - tMin)) * (W - PADX * 2);
  const ty = (r: number) => H - PADY - (r / rMax) * (H - PADY * 2);

  const xs = times.map((t) => tx(t));
  const ys = rtms.map((r) => ty(r));
  const baselineY = ty(0);

  const smoothLinePath = buildMonotoneSplinePath(xs, ys);
  const smoothAreaPath =
    xs.length === 1
      ? ""
      : `${smoothLinePath} L ${xs[xs.length - 1].toFixed(2)},${baselineY.toFixed(2)} L ${xs[0].toFixed(2)},${baselineY.toFixed(2)} Z`;

  // Compute latency stats based on valid successful responses
  const successRtms = pts.filter((c) => c.success).map((c) => c.response_time_ms);
  const avg = successRtms.length > 0 ? Math.round(successRtms.reduce((a, b) => a + b, 0) / successRtms.length) : null;
  const min = successRtms.length > 0 ? Math.min(...successRtms) : null;
  const max = successRtms.length > 0 ? Math.max(...successRtms) : null;

  const formatLatency = (ms: number | null) => {
    if (ms === null) return "—";
    if (ms === 0) return "< 1 ms";
    return `${ms} ms`;
  };

  const formatShortTime = (ms: number) =>
    new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  // Y-axis ticks (top 100% down to baseline 0ms)
  const yLabels = [1.0, 0.75, 0.5, 0.25, 0].map((f) => ({
    y: ty(rMax * f),
    label: f === 0 ? "0 ms" : `${Math.round(rMax * f)} ms`,
  }));

  const activeIdx = hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < pts.length ? hoveredIdx : null;
  const activePoint = activeIdx !== null ? pts[activeIdx] : null;
  const activeLeftPct = activeIdx !== null ? (xs[activeIdx] / W) * 100 : 0;
  const activeTopPct = activeIdx !== null ? (ys[activeIdx] / H) * 100 : 0;

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = plotRef.current;
    if (!el || xs.length === 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < xs.length; i++) {
      const dist = Math.abs(xs[i] - svgX);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    setHoveredIdx(best);
  };

  const denseNodes = pts.length > 72;

  return (
    <div>
      <div className="flex items-stretch gap-2">
        <div
          ref={plotRef}
          onMouseMove={handlePointerMove}
          onMouseLeave={() => setHoveredIdx(null)}
          className="relative min-w-0 flex-1 select-none cursor-crosshair"
          style={{ height: 220 }}
        >
          {/* Crisp solid vector line & dashed grid */}
          <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full overflow-visible" preserveAspectRatio="none">
            <defs>
              <linearGradient id="rtAreaGrad" gradientUnits="userSpaceOnUse" x1="0" y1={PADY} x2="0" y2={baselineY}>
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.20" />
                <stop offset="65%" stopColor="#6366f1" stopOpacity="0.04" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Horizontal precision grid */}
            {yLabels.map(({ y, label }) => (
              <line
                key={label}
                x1={0}
                y1={y}
                x2={W}
                y2={y}
                stroke={label === "0 ms" ? "#3f3f46" : "#27272a"}
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
                strokeDasharray={label === "0 ms" ? undefined : "4,5"}
              />
            ))}

            {/* Average latency reference hairline */}
            {avg !== null && (
              <line
                x1={0}
                y1={ty(avg)}
                x2={W}
                y2={ty(avg)}
                stroke="#818cf8"
                strokeOpacity="0.45"
                strokeWidth="1"
                strokeDasharray="3,4"
                vectorEffect="non-scaling-stroke"
              />
            )}

            {/* Subtle area fill */}
            {smoothAreaPath && <path d={smoothAreaPath} fill="url(#rtAreaGrad)" />}

            {/* Crisp solid single-color monotone spline line */}
            {xs.length > 1 && (
              <path
                d={smoothLinePath}
                fill="none"
                stroke="#818cf8"
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>

          {/* Active hover vertical crosshair */}
          {activeIdx !== null && (
            <div
              style={{ left: `${activeLeftPct}%` }}
              className="pointer-events-none absolute top-2 bottom-2 w-px -translate-x-1/2 bg-zinc-400/50"
            />
          )}

          {/* Small, crisp 1:1 solid dots (never stretched into ovals) */}
          {pts.map((c, i) => {
            const insideIncident = !c.suppressed_by_window_id && isInsideOpenIncident(times[i]);
            const isFailure = !c.success || insideIncident;
            const isMaint = Boolean(c.suppressed_by_window_id);
            const isActive = i === activeIdx;

            const left = `${(xs[i] / W) * 100}%`;
            const top = `${(ys[i] / H) * 100}%`;

            let nodeClass = denseNodes
              ? "h-[4.5px] w-[4.5px] rounded-full bg-emerald-400 ring-1 ring-[#18181b]"
              : "h-[5.5px] w-[5.5px] rounded-full bg-emerald-400 ring-1 ring-[#18181b]";

            if (isMaint) {
              nodeClass = "h-[5px] w-[5px] rounded-full bg-zinc-500 ring-1 ring-[#18181b]";
            } else if (isFailure) {
              nodeClass = "h-[6.5px] w-[6.5px] rounded-full bg-red-500 ring-1 ring-[#18181b]";
            }

            return (
              <span
                key={`node${i}`}
                style={{ left, top }}
                className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-150 ${nodeClass} ${
                  isActive ? "z-20 scale-[1.7] ring-2 ring-white/45" : "z-10"
                }`}
              />
            );
          })}

          {/* Interactive HUD tooltip */}
          {activePoint && activeIdx !== null && (
            <div
              style={{
                left: `${Math.min(Math.max(activeLeftPct, 12), 88)}%`,
                top: activeTopPct > 45 ? `${activeTopPct - 8}%` : `${activeTopPct + 10}%`,
                transform: activeTopPct > 45 ? "translate(-50%, -100%)" : "translate(-50%, 0%)",
              }}
              className="pointer-events-none absolute z-30 min-w-[168px] rounded-lg border border-zinc-700/90 bg-[#141418]/95 px-3 py-2 text-xs shadow-xl backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 font-semibold text-white">
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${
                      activePoint.suppressed_by_window_id
                        ? "bg-zinc-400"
                        : !activePoint.success || isInsideOpenIncident(times[activeIdx])
                          ? "bg-red-500"
                          : "bg-emerald-400"
                    }`}
                  />
                  {formatLatency(rtms[activeIdx])}
                </span>
                {avg !== null && activePoint.success && (
                  <span
                    className={`font-mono text-[10px] ${
                      rtms[activeIdx] > avg ? "text-amber-400" : "text-emerald-400"
                    }`}
                  >
                    {rtms[activeIdx] >= avg ? `+${rtms[activeIdx] - avg}` : `${rtms[activeIdx] - avg}`} ms
                  </span>
                )}
              </div>
              <p className="mt-1 font-mono text-[10.5px] text-zinc-400">
                {formatDateTime(activePoint.checked_at)}
              </p>
            </div>
          )}
        </div>

        {/* Crisp non-stretched right-side Y-axis values aligned to grid lines */}
        <div className="relative w-16 shrink-0 select-none" style={{ height: 220 }}>
          {yLabels.map(({ y, label }) => (
            <span
              key={label}
              style={{ top: `${(y / H) * 100}%` }}
              className="absolute right-0 -translate-y-1/2 whitespace-nowrap font-mono text-[11px] font-medium tabular-nums text-zinc-400"
            >
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* Bottom X-axis time markers aligned under plot area */}
      <div className="mt-1.5 flex justify-between pr-[72px] font-mono text-[10.5px] text-zinc-500">
        <span>{formatShortTime(tMin)}</span>
        {tMax > tMin && <span>{formatShortTime(Math.round((tMin + tMax) / 2))}</span>}
        <span>{tMax === tMin ? "Now" : formatShortTime(tMax)}</span>
      </div>

      {/* Stats row */}
      <div className="mt-4 flex justify-center gap-10">
        <div className="text-center">
          <p className="text-xl font-bold tabular-nums text-indigo-300">{formatLatency(avg)}</p>
          <p className="mt-0.5 text-xs text-zinc-500">Average</p>
        </div>
        <div className="text-center">
          <p className="text-xl font-bold tabular-nums text-emerald-400">{formatLatency(min)}</p>
          <p className="mt-0.5 text-xs text-zinc-500">Minimum</p>
        </div>
        <div className="text-center">
          <p className="text-xl font-bold tabular-nums text-red-400">{formatLatency(max)}</p>
          <p className="mt-0.5 text-xs text-zinc-500">Maximum</p>
        </div>
        <div className="text-center">
          <p className="text-xl font-bold tabular-nums text-zinc-300">{pts.length}</p>
          <p className="mt-0.5 text-xs text-zinc-500">Data points</p>
        </div>
      </div>
    </div>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

const CARD_3D_BASE =
  "group relative overflow-hidden flex flex-col rounded-2xl border bg-gradient-to-b from-[#232329] via-[#18181c] to-[#121215] p-5 shadow-[0_14px_28px_-10px_rgba(0,0,0,0.9),0_2px_6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12),inset_0_-2px_0_rgba(0,0,0,0.55)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-zinc-500/80 hover:shadow-[0_22px_38px_-10px_rgba(0,0,0,0.95),0_0_24px_-6px_rgba(255,255,255,0.08),inset_0_1px_0_rgba(255,255,255,0.2)]";

function StatCard({ label, badge, children, accent, wide }: {
  label: string; badge?: string; children: React.ReactNode; accent?: string; wide?: boolean;
}) {
  return (
    <div className={`${CARD_3D_BASE} ${accent ?? "border-zinc-700/75"} ${wide ? "col-span-2" : ""}`}>
      <span className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
      <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.06] to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full" />
      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{label}</span>
        {badge && (
          <span className="rounded-md border border-zinc-700/80 bg-[#26262e] px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            {badge}
          </span>
        )}
      </div>
      <div className="relative z-10 mt-3 flex-1">{children}</div>
    </div>
  );
}

// ─── Pagination bar ───────────────────────────────────────────────────────────

function PaginationBar({ pagination, onChange }: { pagination: Pagination; onChange: (p: number) => void }) {
  const { page, total_pages, total, per_page } = pagination;
  const from = (page - 1) * per_page + 1;
  const to = Math.min(page * per_page, total);

  return (
    <div className="flex items-center justify-between border-t border-zinc-800 px-6 py-3">
      <span className="text-xs text-zinc-500">
        Showing <span className="text-zinc-300">{from}–{to}</span> of <span className="text-zinc-300">{total}</span> checks
      </span>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
          className="grid h-7 w-7 place-items-center rounded-md text-zinc-500 transition hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        {Array.from({ length: total_pages }, (_, i) => i + 1)
          .filter((p) => p === 1 || p === total_pages || Math.abs(p - page) <= 1)
          .reduce<(number | "...")[]>((acc, p, i, arr) => {
            if (i > 0 && (arr[i - 1] as number) < p - 1) acc.push("...");
            acc.push(p);
            return acc;
          }, [])
          .map((p, i) =>
            p === "..." ? (
              <span key={`e${i}`} className="px-1 text-xs text-zinc-600">…</span>
            ) : (
              <button
                key={p}
                onClick={() => onChange(p as number)}
                className={`h-7 min-w-[28px] rounded-md px-2 text-xs font-semibold transition ${
                  page === p ? "bg-indigo-600 text-white" : "text-zinc-400 hover:bg-zinc-800 hover:text-white"
                }`}
              >
                {p}
              </button>
            )
          )}
        <button
          onClick={() => onChange(page + 1)}
          disabled={page >= total_pages}
          className="grid h-7 w-7 place-items-center rounded-md text-zinc-500 transition hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

function MonitorDetailPageInner() {
  const params  = useParams();
  const router  = useRouter();
  const searchParams = useSearchParams();
  const workspaceId = searchParams?.get("workspace") || null;
  const monitorId = params?.monitorId as string;

  // Dashboard data (header + chart + summary)
  const [data, setData]       = useState<(DashboardData & { workspace_role?: string }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);
  const workspaceRole = data?.workspace_role || "owner";
  const canEdit = hasWorkspacePermission(workspaceRole, "editor");
  const canAdmin = hasWorkspacePermission(workspaceRole, "admin");

  // Chart controls
  const [chartWindow, setChartWindow] = useState<ChartWindow>("1h");

  // Pause / delete
  const [pausing, setPausing]               = useState(false);
  const [pauseError, setPauseError]         = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting]             = useState(false);
  const [deleteError, setDeleteError]       = useState<string | null>(null);

  // Checks table (backend-paginated)
  const [checkFilter, setCheckFilter]     = useState<CheckFilter>("all");
  const [checkWindow, setCheckWindow]     = useState<ChartWindow | "all">("all");
  const [checkPage, setCheckPage]         = useState(1);
  const [checks, setChecks]               = useState<Check[]>([]);
  const [checkPagination, setCheckPagination] = useState<Pagination | null>(null);
  const [checksLoading, setChecksLoading] = useState(false);

  // Incident page
  const [incidentPage, setIncidentPage] = useState(5);
  const [pollCycle, setPollCycle] = useState(0);

  // ── 1-second ticker — keeps timeAgo() and uptimeSinceDuration() live ────────
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1_000);
    return () => clearInterval(id);
  }, []);

  // ── Fetch dashboard (header + chart) ────────────────────────────────────────

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setError(null);
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/monitors/${monitorId}`, workspaceId), { credentials: "include" });
      if (res.status === 404) { router.replace(appendWorkspaceQuery("/dashboard/uptime-cron", workspaceId)); return; }
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      setData(await res.json());
    } catch (e: unknown) {
      if (!silent) setError(e instanceof Error ? e.message : "Failed to load monitor");
    } finally {
      setLoading(false);
    }
  }, [monitorId, router, workspaceId]);

  // ── Fetch checks (paginated, filtered) ──────────────────────────────────────

  const fetchChecks = useCallback(async (page: number, filter: CheckFilter, window: string) => {
    setChecksLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        per_page: "15",
        filter,
        ...(window !== "all" ? { window } : {}),
      });
      const res = await fetch(appendWorkspaceQuery(`${API}/monitors/${monitorId}/checks?${qs}`, workspaceId), { credentials: "include" });
      if (!res.ok) return;
      const json = await res.json();
      setChecks(json.checks);
      setCheckPagination(json.pagination);
    } finally {
      setChecksLoading(false);
    }
  }, [monitorId, workspaceId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    fetchChecks(checkPage, checkFilter, checkWindow);
  }, [fetchChecks, checkPage, checkFilter, checkWindow]);

  // Punctual deadline-aware refresh: wakes right after next check is due (+400ms), or retries every 2s until updated
  useEffect(() => {
    const mon = data?.monitor;
    let delayMs = 15_000;
    if (mon && !mon.is_paused && mon.monitor_type !== "heartbeat" && mon.interval_seconds > 0) {
      const lastMs = mon.last_checked_at ? new Date(mon.last_checked_at).getTime() : 0;
      if (lastMs > 0) {
        const nextDueMs = lastMs + mon.interval_seconds * 1000 + 400;
        const delta = nextDueMs - Date.now();
        delayMs = delta > 0 ? Math.min(delta, 15_000) : 2_000;
      } else {
        delayMs = 3_000;
      }
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        await Promise.all([
          fetchData(true),
          fetchChecks(checkPage, checkFilter, checkWindow),
        ]);
      } finally {
        if (!cancelled) setPollCycle((c) => c + 1);
      }
    }, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pollCycle, data?.monitor?.last_checked_at, data?.monitor?.interval_seconds, data?.monitor?.is_paused, data?.monitor?.monitor_type, fetchData, fetchChecks, checkPage, checkFilter, checkWindow]);

  // Reset to page 1 when filter/window changes
  function applyCheckFilter(f: CheckFilter) { setCheckFilter(f); setCheckPage(1); }
  function applyCheckWindow(w: ChartWindow | "all") { setCheckWindow(w); setCheckPage(1); }

  // ── Pause / Resume ──────────────────────────────────────────────────────────

  async function handlePauseToggle() {
    if (!data || pausing) return;
    setPausing(true);
    setPauseError(null);
    const newPaused = !data.monitor.is_paused;
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/monitors/${monitorId}/pause`, workspaceId), {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paused: newPaused }),
      });
      if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.error || `Error ${res.status}`); }
      setData((d) => d ? { ...d, monitor: { ...d.monitor, is_paused: newPaused, status: newPaused ? "paused" : "pending" } } : d);
      await fetchData(true);
    } catch (e: unknown) {
      setPauseError(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setPausing(false);
    }
  }

  // ── Delete ──────────────────────────────────────────────────────────────────

  async function handleDeleteConfirm() {
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/monitors/${monitorId}`, workspaceId), { method: "DELETE", credentials: "include" });
      if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.error || `Error ${res.status}`); }
      router.replace(appendWorkspaceQuery("/dashboard/uptime-cron", workspaceId));
    } catch (e: unknown) {
      setDeleteError(e instanceof Error ? e.message : "Failed to delete");
      setDeleting(false);
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <main className="flex min-h-full items-center justify-center bg-black">
        <Loader2 className="h-10 w-10 animate-spin text-zinc-600" />
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="flex min-h-full flex-col items-center justify-center gap-4 bg-black text-white">
        <XCircle className="h-10 w-10 text-red-500" />
        <p className="text-zinc-400">{error ?? "Monitor not found"}</p>
        <Link href={appendWorkspaceQuery("/dashboard/uptime-cron", workspaceId)} className="text-sm text-indigo-400 hover:underline">← Back to monitors</Link>
      </main>
    );
  }

  const { monitor, checks: chartChecks, incidents, summary, up_since, mtbf_hours } = data;
  const displayUrl = monitor.monitor_type === "ping" || monitor.monitor_type === "port" ? (monitor.target_host ?? "") : (monitor.monitor_type === "dns" ? (monitor.dns_hostname ?? "") : monitor.url);
  const host = (() => { try { return new URL(displayUrl).hostname; } catch { return displayUrl; } })();

  const latestCheckFailed = monitor.status === "up" && chartChecks.length > 0 && !chartChecks[0].success && !chartChecks[0].suppressed_by_window_id;

  let statusConfig = {
    up:      { label: "Up",      dot: "bg-emerald-500",              badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20", icon: <TrendingUp  className="h-5 w-5 text-emerald-400" /> },
    down:    { label: "Down",    dot: "bg-red-500 animate-pulse",    badge: "bg-red-500/15 text-red-400 border-red-500/20",             icon: <TrendingDown className="h-5 w-5 text-red-400" /> },
    paused:  { label: "Paused",  dot: "bg-zinc-500",                 badge: "bg-zinc-700/30 text-zinc-400 border-zinc-600/30",          icon: <Pause       className="h-5 w-5 text-zinc-400" /> },
    pending: { label: "Pending", dot: "bg-yellow-500 animate-pulse", badge: "bg-yellow-500/15 text-yellow-400 border-yellow-500/20",    icon: <Loader2     className="h-5 w-5 animate-spin text-yellow-400" /> },
  }[monitor.status];

  if (latestCheckFailed) {
    statusConfig = {
      label: "Degraded",
      dot: "bg-amber-500 animate-pulse",
      badge: "bg-amber-500/15 text-amber-400 border-amber-500/20",
      icon: <TrendingDown className="h-5 w-5 text-amber-400" />
    };
  }

  if (monitor.under_maintenance) {
    statusConfig = {
      label: "Maintenance",
      dot: "bg-zinc-500 animate-pulse",
      badge: "bg-zinc-500/15 text-zinc-300 border-zinc-500/20",
      icon: <Settings className="h-5 w-5 text-zinc-400" />
    };
  }

  const s24  = summary["24h"];
  const s7d  = summary["7d"];
  const s30d = summary["30d"];

  const cardStateKey = monitor.under_maintenance
    ? "maintenance"
    : monitor.is_paused || monitor.status === "paused"
      ? "paused"
      : monitor.status === "down"
        ? "down"
        : latestCheckFailed
          ? "degraded"
          : monitor.status === "up"
            ? "up"
            : "pending";

  const cardTheme = {
    up: {
      iconSrc: "/server_security_transparent.webp",
      borderGradient:
        "radial-gradient(96px 68px at 0% 0%, #4ade80 0%, #22c55e 34%, rgba(34,197,94,0.24) 64%, transparent 86%), " +
        "radial-gradient(96px 68px at 100% 100%, #4ade80 0%, #22c55e 34%, rgba(34,197,94,0.24) 64%, transparent 86%), " +
        "linear-gradient(155deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.09) 48%, rgba(255,255,255,0.20) 100%)",
      innerCornerTint: "rgba(34, 197, 94, 0.12)",
      dotClass: "bg-emerald-500",
      dividerGradient: "linear-gradient(180deg, transparent 0%, rgba(34,197,94,0.68) 50%, transparent 100%)",
      dividerShadow: "none",
      activityText: "text-emerald-400",
      headingText: "text-white",
    },
    down: {
      iconSrc: "/Blocked%20Server%20Security%20Icon.png",
      borderGradient:
        "radial-gradient(96px 68px at 0% 0%, #f87171 0%, #ef4444 34%, rgba(239,68,68,0.26) 64%, transparent 86%), " +
        "radial-gradient(96px 68px at 100% 100%, #f87171 0%, #ef4444 34%, rgba(239,68,68,0.26) 64%, transparent 86%), " +
        "linear-gradient(155deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.09) 48%, rgba(255,255,255,0.20) 100%)",
      innerCornerTint: "rgba(239, 68, 68, 0.14)",
      dotClass: "bg-red-500",
      dividerGradient: "linear-gradient(180deg, transparent 0%, rgba(239,68,68,0.72) 50%, transparent 100%)",
      dividerShadow: "none",
      activityText: "text-red-400",
      headingText: "text-white",
    },
    degraded: {
      iconSrc: "/Blocked%20Server%20Security%20Icon.png",
      borderGradient:
        "radial-gradient(96px 68px at 0% 0%, #fbbf24 0%, #f59e0b 34%, rgba(245,158,11,0.24) 64%, transparent 86%), " +
        "radial-gradient(96px 68px at 100% 100%, #fbbf24 0%, #f59e0b 34%, rgba(245,158,11,0.24) 64%, transparent 86%), " +
        "linear-gradient(155deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.09) 48%, rgba(255,255,255,0.20) 100%)",
      innerCornerTint: "rgba(245, 158, 11, 0.12)",
      dotClass: "bg-amber-500",
      dividerGradient: "linear-gradient(180deg, transparent 0%, rgba(245,158,11,0.68) 50%, transparent 100%)",
      dividerShadow: "none",
      activityText: "text-amber-400",
      headingText: "text-white",
    },
    paused: {
      iconSrc: "/server_security_transparent.webp",
      borderGradient:
        "linear-gradient(155deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.08) 50%, rgba(255,255,255,0.18) 100%)",
      innerCornerTint: "rgba(161, 161, 170, 0.08)",
      dotClass: "bg-zinc-400",
      dividerGradient: "linear-gradient(180deg, transparent 0%, rgba(161,161,170,0.5) 50%, transparent 100%)",
      dividerShadow: "none",
      activityText: "text-zinc-400",
      headingText: "text-zinc-200",
    },
    maintenance: {
      iconSrc: "/server_security_transparent.webp",
      borderGradient:
        "radial-gradient(96px 68px at 0% 0%, #fbbf24 0%, #f59e0b 34%, rgba(245,158,11,0.22) 64%, transparent 86%), " +
        "radial-gradient(96px 68px at 100% 100%, #fbbf24 0%, #f59e0b 34%, rgba(245,158,11,0.22) 64%, transparent 86%), " +
        "linear-gradient(155deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.08) 50%, rgba(255,255,255,0.20) 100%)",
      innerCornerTint: "rgba(245, 158, 11, 0.11)",
      dotClass: "bg-amber-500",
      dividerGradient: "linear-gradient(180deg, transparent 0%, rgba(245,158,11,0.6) 50%, transparent 100%)",
      dividerShadow: "none",
      activityText: "text-amber-400",
      headingText: "text-white",
    },
    pending: {
      iconSrc: "/server_security_transparent.webp",
      borderGradient:
        "radial-gradient(96px 68px at 0% 0%, #facc15 0%, #eab308 34%, rgba(234,179,8,0.22) 64%, transparent 86%), " +
        "radial-gradient(96px 68px at 100% 100%, #facc15 0%, #eab308 34%, rgba(234,179,8,0.22) 64%, transparent 86%), " +
        "linear-gradient(155deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.08) 50%, rgba(255,255,255,0.20) 100%)",
      innerCornerTint: "rgba(234, 179, 8, 0.11)",
      dotClass: "bg-yellow-400",
      dividerGradient: "linear-gradient(180deg, transparent 0%, rgba(234,179,8,0.6) 50%, transparent 100%)",
      dividerShadow: "none",
      activityText: "text-yellow-400",
      headingText: "text-white",
    },
  }[cardStateKey];

  const checkWindowOptions: { label: string; value: ChartWindow | "all" }[] = [
    { label: "All time", value: "all" },
    { label: "1h",       value: "1h" },
    { label: "3h",       value: "3h" },
    { label: "6h",       value: "6h" },
    { label: "12h",      value: "12h" },
  ];

  return (
    <>
      {showDeleteModal && (
        <DeleteModal url={monitor.url} onConfirm={handleDeleteConfirm}
          onCancel={() => { setShowDeleteModal(false); setDeleteError(null); }} loading={deleting} />
      )}

      <main className="min-h-full bg-black px-6 py-8 text-zinc-100 lg:px-10">
        <div className="mx-auto w-full max-w-7xl space-y-6">

          {/* ── Header ── */}
          <header className="flex flex-col gap-4 border-b border-zinc-800 pb-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <Link href={appendWorkspaceQuery("/dashboard/uptime-cron", workspaceId)}
                className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-zinc-800 text-zinc-400 transition hover:border-zinc-600 hover:text-white">
                <ChevronLeft className="h-4 w-4" />
              </Link>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusConfig.badge}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${statusConfig.dot}`} />
                    {statusConfig.label}
                  </span>
                  <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-xs text-zinc-400">
                    {monitor.monitor_type === "ping" 
                      ? "PING" 
                      : monitor.monitor_type === "port"
                        ? `PORT :${monitor.target_port}`
                        : monitor.monitor_type === "heartbeat"
                          ? "HEARTBEAT"
                          : monitor.monitor_type === "dns"
                            ? `DNS / ${monitor.dns_record_type}`
                            : monitor.monitor_type === "keyword" 
                            ? `${monitor.http_method} / KEYWORD` 
                            : monitor.monitor_type === "api"
                            ? `${monitor.http_method} / API`
                            : monitor.monitor_type === "udp"
                            ? `UDP / ${monitor.udp_probe_type?.toUpperCase() || 'RAW'}`
                            : `${monitor.http_method} / HTTP`}
                  </span>
                  {monitor.group_name && (
                    <span className="text-xs text-zinc-500">in <span className="text-zinc-300">{monitor.group_name}</span></span>
                  )}
                </div>
                <h1 className="mt-2 text-xl font-bold text-white sm:text-2xl">{host}</h1>
                {monitor.monitor_type !== "ping" && monitor.monitor_type !== "port" && monitor.monitor_type !== "heartbeat" && monitor.monitor_type !== "dns" && (
                  <a href={monitor.url} target="_blank" rel="noopener noreferrer"
                    className="mt-0.5 flex items-center gap-1 text-sm text-indigo-400 hover:text-indigo-300">
                    {monitor.url} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-2 sm:ml-auto">
              <div className="flex items-center gap-2">
                <button onClick={() => fetchData(false)} title="Refresh"
                  className="grid h-9 w-9 place-items-center rounded-lg border border-zinc-700/80 bg-[#18181b] text-zinc-300 transition hover:border-zinc-600 hover:bg-[#242429] hover:text-white">
                  <RefreshCw className="h-4 w-4" />
                </button>
                {canEdit && (
                  <button onClick={handlePauseToggle} disabled={pausing}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-700/80 bg-[#18181b] px-3 text-sm font-semibold text-zinc-200 transition hover:border-zinc-600 hover:bg-[#242429] disabled:cursor-wait disabled:opacity-50">
                    {pausing ? <Loader2 className="h-4 w-4 animate-spin" /> : monitor.is_paused ? <Play className="h-4 w-4 text-emerald-400" /> : <Pause className="h-4 w-4" />}
                    {monitor.is_paused ? "Resume" : "Pause"}
                  </button>
                )}
                {canAdmin && (
                  <button onClick={() => { setShowDeleteModal(true); setDeleteError(null); }} title="Delete monitor"
                    className="grid h-9 w-9 place-items-center rounded-lg border border-zinc-700/80 bg-[#18181b] text-zinc-400 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              {pauseError  && <p className="text-xs text-red-400">{pauseError}</p>}
              {deleteError && <p className="text-xs text-red-400">{deleteError}</p>}
            </div>
          </header>

          {/* ── Heartbeat URL Banner ── */}
          {monitor.monitor_type === "heartbeat" && (
            <section className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-5">
              <h2 className="text-sm font-bold text-indigo-200">Ping URL</h2>
              <p className="mt-1 text-xs text-indigo-300/70">
                Send an HTTP GET or POST request to this URL to signal that your job has run successfully.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <code className="flex-1 rounded border border-indigo-500/20 bg-black/40 px-3 py-2 text-sm text-indigo-300 select-all">
                  {process.env.NEXT_PUBLIC_API_URL || ""}/api/uptime-cron/ping/{monitor.heartbeat_token}
                </code>
              </div>
              <div className="mt-4 flex flex-wrap gap-4 text-xs text-zinc-400">
                <span><strong className="text-zinc-200">Expected interval:</strong> {formatInterval(monitor.interval_seconds)}</span>
                <span><strong className="text-zinc-200">Grace period:</strong> {monitor.grace_period_seconds ? formatInterval(monitor.grace_period_seconds) : 'None'}</span>
                <span><strong className="text-zinc-200">Last ping:</strong> {timeAgo(monitor.last_ping_at)}</span>
              </div>
            </section>
          )}

          {/* ── Status cards: 5-column grid ── */}
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-[2.15fr_0.78fr_1.22fr_0.82fr_0.82fr]">

            {/* ① Status + Last Check — Clean Symmetric Corner Border Card (No Overglow) */}
            <div
              className="group relative col-span-2 lg:col-span-1 rounded-[22px] p-[1.5px] shadow-[0_14px_28px_-10px_rgba(0,0,0,0.9),0_2px_6px_rgba(0,0,0,0.6)] transition-all duration-300 ease-out hover:-translate-y-1"
              style={{ background: cardTheme.borderGradient }}
            >
              {/* Inner 3D slate body matching sibling cards inside the continuous 1.5px border */}
              <div
                className="relative z-10 flex h-full w-full flex-col justify-between overflow-hidden rounded-[20.5px] bg-gradient-to-b from-[#232329] via-[#18181c] to-[#121215] px-4 py-4 xl:px-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),inset_0_-2px_0_rgba(0,0,0,0.55)]"
              >
                {/* Soft inner corner illumination & smooth curved dark-glass reflection (no harsh lines) */}
                <svg
                  aria-hidden
                  viewBox="0 0 460 190"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  <defs>
                    <linearGradient id={`cardGlassRightSweep-${monitor.id}`} x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="rgba(255,255,255,0.042)" />
                      <stop offset="50%" stopColor="rgba(255,255,255,0.012)" />
                      <stop offset="100%" stopColor="rgba(0,0,0,0)" />
                    </linearGradient>
                    <radialGradient id={`cardTopLeftGlow-${monitor.id}`} cx="0%" cy="0%" r="45%">
                      <stop offset="0%" stopColor={cardTheme.innerCornerTint} />
                      <stop offset="100%" stopColor="rgba(0,0,0,0)" />
                    </radialGradient>
                    <radialGradient id={`cardBottomRightGlow-${monitor.id}`} cx="100%" cy="100%" r="45%">
                      <stop offset="0%" stopColor={cardTheme.innerCornerTint} />
                      <stop offset="100%" stopColor="rgba(0,0,0,0)" />
                    </radialGradient>
                  </defs>
                  {/* Large smooth dark glass reflection sweeping across right half */}
                  <path
                    d="M 278 0 C 266 72, 232 136, 176 190 L 460 190 L 460 0 Z"
                    fill={`url(#cardGlassRightSweep-${monitor.id})`}
                  />
                  {/* Soft restrained radial corner tints */}
                  <rect x="0" y="0" width="220" height="120" fill={`url(#cardTopLeftGlow-${monitor.id})`} />
                  <rect x="240" y="70" width="220" height="120" fill={`url(#cardBottomRightGlow-${monitor.id})`} />
                </svg>

                {/* Subtle hover glass sweep */}
                <span aria-hidden className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.035] to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full" />

                {/* Card Foreground Content */}
                <div className="relative z-10 flex h-full items-stretch justify-between gap-2.5 xl:gap-3">
                  {/* Left section: Pills row + Large 3D server graphic & Up/Down label */}
                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                    {/* Top pill badge — System Status only with flat solid status dot */}
                    <div className="flex items-center">
                      <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${cardTheme.dotClass}`} />
                        <span className="whitespace-nowrap text-[11px] xl:text-[11.5px] font-medium tracking-tight text-zinc-200">
                          System Status
                        </span>
                      </span>
                    </div>

                    {/* Prominent Server 3D asset + large bold label + duration */}
                    <div className="flex items-center gap-2.5 xl:gap-3.5">
                      <Image
                        src={cardTheme.iconSrc}
                        alt={statusConfig.label}
                        width={92}
                        height={92}
                        unoptimized
                        className="-ml-1 h-[74px] w-[74px] xl:h-[88px] xl:w-[88px] shrink-0 select-none object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.85)] transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="min-w-0">
                        <span className={`block text-[32px] xl:text-[38px] leading-[0.95] font-bold tracking-[-0.025em] ${cardTheme.headingText}`}>
                          {statusConfig.label}
                        </span>
                        {monitor.status === "up" && !latestCheckFailed && up_since && (
                          <div className="mt-2 flex items-center gap-1.5 whitespace-nowrap text-[11.5px] xl:text-[12.5px] text-zinc-400">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                            <span>
                              Up for <strong className="font-semibold text-white">{uptimeSinceDuration(up_since)}</strong>
                            </span>
                          </div>
                        )}
                        {latestCheckFailed && (
                          <div className="mt-2 flex flex-col gap-0.5">
                            <p className="text-xs font-medium text-amber-400">Last check failed</p>
                            <p className="text-[11px] text-zinc-400">Verification retry in progress</p>
                          </div>
                        )}
                        {monitor.status === "down" && (
                          <div className="mt-2 flex flex-col gap-1.5">
                            <div className="flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-red-400">
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                              <span>Incident ongoing</span>
                            </div>
                            {incidents.find((i) => !i.resolved_at) && (
                              <Link
                                href={appendWorkspaceQuery(`/dashboard/uptime-cron/incidents/${incidents.find((i) => !i.resolved_at)?.id}`, workspaceId)}
                                className="inline-flex max-w-max items-center gap-1 rounded-lg border border-red-500/35 bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold text-red-300 transition hover:bg-red-500/25"
                              >
                                View Incident <ExternalLink className="h-3 w-3" />
                              </Link>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Center vertical glowing divider */}
                  <div
                    className="my-2.5 w-px shrink-0 self-stretch"
                    style={{
                      background: cardTheme.dividerGradient,
                      boxShadow: cardTheme.dividerShadow,
                    }}
                  />

                  {/* Right section: Centered Calendar Last Check + Time ago + Pill */}
                  <div className="flex shrink-0 flex-col items-center justify-between py-1 pl-1 xl:pl-2 pr-0.5 text-center sm:min-w-[104px] xl:min-w-[126px]">
                    <div className="flex items-center gap-1.5 whitespace-nowrap text-[11.5px] xl:text-[12px] font-medium text-zinc-400">
                      <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                      <span>Last Check</span>
                    </div>
                    <p className="whitespace-nowrap text-[19px] xl:text-[23px] leading-tight font-bold tabular-nums tracking-tight text-white">
                      {timeAgo(monitor.last_checked_at)}
                    </p>
                    <div className="inline-flex items-center gap-1.5 xl:gap-2 whitespace-nowrap rounded-full border border-white/[0.1] bg-white/[0.03] px-2.5 xl:px-3.5 py-1 xl:py-1.5 text-[11px] xl:text-[12px] text-zinc-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                      <Activity className={`h-3.5 w-3.5 ${cardTheme.activityText}`} />
                      <span>
                        Every <strong className="font-semibold text-white">{formatInterval(monitor.interval_seconds)}</strong>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ② MTBF */}
            <StatCard label="MTBF" badge="AVG">
              <p className="text-2xl font-bold tracking-tight tabular-nums text-white">{mtbfDisplay(mtbf_hours)}</p>
              <p className="mt-1.5 text-xs text-zinc-400">Mean time between failures</p>
            </StatCard>

            {/* ③ Last 12 hours (Raw Checks) */}
            <div className={`${CARD_3D_BASE} col-span-2 lg:col-span-1 border-zinc-700/75`}>
              <span className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
              <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.06] to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full" />
              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Last 12 hours</span>
                <span className="rounded-md border border-zinc-700/80 bg-[#26262e] px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  LIVE
                </span>
              </div>
              <div className="relative z-10 mt-3 flex items-baseline gap-3">
                <p className={`text-3xl font-bold tracking-tight tabular-nums ${uptimePctColor(s24.uptime_pct)}`}>
                  {s24.uptime_pct !== null ? `${Number(s24.uptime_pct).toFixed(2)}%` : "—"}
                </p>
                <span className="rounded-full border border-zinc-700/70 bg-[#222229] px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                  {s24.incident_count} incident{s24.incident_count !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="relative z-10 mt-3 flex-1">
                <UptimeBar checks={chartChecks} />
              </div>
              <div className="relative z-10 mt-2 flex justify-between text-[10px] font-mono text-zinc-500">
                <span>12h ago</span><span>Now</span>
              </div>
            </div>

            {/* ④ Last 7 days */}
            <StatCard label="Last 7 days" badge="7D">
              <p className={`text-2xl font-bold tracking-tight tabular-nums ${uptimePctColor(s7d.uptime_pct)}`}>
                {s7d.uptime_pct !== null ? `${Number(s7d.uptime_pct).toFixed(3)}%` : "—"}
              </p>
              <p className="mt-1.5 text-xs text-zinc-400">{s7d.incident_count} incident{s7d.incident_count !== 1 ? "s" : ""}</p>
            </StatCard>

            {/* ⑤ Last 30 days */}
            <StatCard label="Last 30 days" badge="30D">
              <p className={`text-2xl font-bold tracking-tight tabular-nums ${uptimePctColor(s30d.uptime_pct)}`}>
                {s30d.uptime_pct !== null ? `${Number(s30d.uptime_pct).toFixed(3)}%` : "—"}
              </p>
              <p className="mt-1.5 text-xs text-zinc-400">{s30d.incident_count} incident{s30d.incident_count !== 1 ? "s" : ""}</p>
            </StatCard>
          </div>

          {/* ── Response time chart ── */}
          <section className="rounded-xl border border-zinc-700/75 bg-[#18181b] p-6 shadow-sm">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-white">Response time</h2>
              {/* Legend matching chart node markers */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
                  Success
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full bg-red-500" />
                  Failure
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-3.5 border-t border-dashed border-indigo-400/75" />
                  Avg
                </span>
              </div>
              {/* Window selector */}
              <div className="flex overflow-hidden rounded-lg border border-zinc-700">
                {(["1h", "3h", "6h", "12h"] as ChartWindow[]).map((w) => (
                  <button key={w} onClick={() => setChartWindow(w)}
                    className={`px-3 py-1.5 text-xs font-semibold transition
                      ${chartWindow === w ? "bg-indigo-600 text-white" : "text-zinc-400 hover:bg-zinc-800 hover:text-white"}`}>
                    {w}
                  </button>
                ))}
              </div>
            </div>
            <ResponseTimeChart checks={chartChecks} windowH={chartWindow} incidents={incidents} />
          </section>

          {/* ── Latest incidents ── */}
          <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
            <div className="flex items-center justify-between border-b border-zinc-700/75 bg-[#202025] px-6 py-4">
              <h2 className="text-sm font-bold text-white">Latest incidents</h2>
              <span className="text-xs text-zinc-400">{incidents.length} total</span>
            </div>

            {incidents.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-12">
                <CheckCircle2 className="h-10 w-10 text-emerald-500/40" />
                <p className="text-sm text-zinc-500">No incidents — great reliability!</p>
              </div>
            ) : (
              <>
                <div className="hidden grid-cols-4 gap-4 border-b border-zinc-800/50 px-6 py-2 text-xs font-semibold uppercase tracking-wider text-zinc-600 md:grid">
                  <span>Status</span><span>Root cause</span><span>Started</span><span>Duration</span>
                </div>
                {incidents.slice(0, incidentPage).map((inc) => (
                  <Link key={inc.id}
                    href={appendWorkspaceQuery(`/dashboard/uptime-cron/incidents/${inc.id}`, workspaceId)}
                    className="grid grid-cols-2 items-start gap-4 border-b border-zinc-800/40 px-6 py-3 last:border-b-0 md:grid-cols-4 md:items-center hover:bg-zinc-800/30 transition cursor-pointer group">
                    <div className="flex items-center gap-2">
                      {inc.resolved_at
                        ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                        : <XCircle className="h-4 w-4 shrink-0 animate-pulse text-red-500" />}
                      <span className={`text-sm font-semibold ${inc.resolved_at ? "text-emerald-400" : "text-red-400"}`}>
                        {inc.resolved_at ? "Resolved" : "Ongoing"}
                      </span>
                    </div>
                    <div>
                      {causeBadge(inc.cause)}
                      {inc.first_error_message && (
                        <p className="mt-0.5 max-w-xs truncate text-xs text-zinc-500" title={inc.first_error_message}>
                          {inc.first_error_message}
                        </p>
                      )}
                    </div>
                    <span className="text-xs text-zinc-400">{formatDateTime(inc.started_at)}</span>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-zinc-400">{incidentDuration(inc.started_at, inc.resolved_at)}</span>
                      <ChevronRight className="h-3.5 w-3.5 text-zinc-700 opacity-0 group-hover:opacity-100 transition" />
                    </div>
                  </Link>
                ))}
                {incidents.length > incidentPage && (
                  <div className="border-t border-zinc-800 px-6 py-3">
                    <button onClick={() => setIncidentPage((p) => p + 10)}
                      className="text-sm font-semibold text-indigo-400 hover:text-indigo-300">
                      Load more incidents
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          {/* ── Checks log (backend-paginated, filtered) ── */}
          <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-700/75 bg-[#202025] px-6 py-4">
              <h2 className="text-sm font-bold text-white">Check logs</h2>
              {checkPagination && (
                <span className="text-xs text-zinc-400">{checkPagination.total} total checks</span>
              )}
            </div>

            {/* Filters toolbar */}
            <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800/60 px-6 py-3">
              <Filter className="h-3.5 w-3.5 shrink-0 text-zinc-600" />

              {/* Status filter */}
              <div className="flex overflow-hidden rounded-md border border-zinc-700 text-xs">
                {(["all", "up", "down"] as CheckFilter[]).map((f) => (
                  <button key={f} onClick={() => applyCheckFilter(f)}
                    className={`px-2.5 py-1 font-semibold capitalize transition
                      ${checkFilter === f ? (f === "up" ? "bg-emerald-600 text-white" : f === "down" ? "bg-red-600 text-white" : "bg-zinc-700 text-white") : "text-zinc-400 hover:bg-zinc-800"}`}>
                    {f === "all" ? "All" : f === "up" ? "✓ Up" : "✗ Down"}
                  </button>
                ))}
              </div>

              {/* Time window filter */}
              <div className="flex overflow-hidden rounded-md border border-zinc-700 text-xs">
                {checkWindowOptions.map(({ label, value }) => (
                  <button key={value} onClick={() => applyCheckWindow(value)}
                    className={`px-2.5 py-1 font-semibold transition
                      ${checkWindow === value ? "bg-indigo-600 text-white" : "text-zinc-400 hover:bg-zinc-800"}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Table header */}
            <div className="hidden grid-cols-[1fr_auto_auto_auto_2fr] gap-4 border-b border-zinc-800/50 px-6 py-2 text-xs font-semibold uppercase tracking-wider text-zinc-600 md:grid">
              <span>Time</span>
              <span className="text-center">Status</span>
              <span className="text-right">HTTP</span>
              <span className="text-right">Response time</span>
              <span>Message</span>
            </div>

            {/* Rows */}
            {checksLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-zinc-600" />
              </div>
            ) : checks.length === 0 ? (
              <div className="flex items-center justify-center py-12 text-sm text-zinc-600">
                No checks match the current filter
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/40">
                {checks.map((c, i) => {
                  let rowState = !c.success ? "down" : c.is_slow ? "slow" : "up";
                  if (c.suppressed_by_window_id) rowState = "maintenance";

                  return (
                    <div key={i}
                      className={`grid grid-cols-[1fr_auto_auto_auto_2fr] items-center gap-4 px-6 py-3 transition-colors
                        ${
                          rowState === "down" ? "hover:bg-red-500/5"
                          : rowState === "slow" ? "hover:bg-amber-500/5"
                          : rowState === "maintenance" ? "hover:bg-zinc-500/5"
                          : "hover:bg-emerald-500/5"
                        }`}>
                      {/* Time + dot */}
                      <div className="flex items-center gap-2 text-xs text-zinc-400">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${
                          rowState === "down" ? "bg-red-500"
                          : rowState === "slow" ? "bg-amber-400"
                          : rowState === "maintenance" ? "bg-zinc-500"
                          : "bg-emerald-500"
                        }`} />
                        {formatDateTime(c.checked_at)}
                      </div>
                      {/* Status badge */}
                      <span className={`inline-block rounded-md px-2 py-0.5 text-center text-xs font-bold ${
                        rowState === "down" ? "bg-red-500/15 text-red-300"
                        : rowState === "slow" ? "bg-amber-500/15 text-amber-300"
                        : rowState === "maintenance" ? "bg-zinc-500/20 text-zinc-400"
                        : "bg-emerald-500/15 text-emerald-300"
                      }`}>
                        {rowState === "down" ? "DOWN" : rowState === "slow" ? "SLOW" : rowState === "maintenance" ? "MAINTENANCE" : "UP"}
                      </span>
                      {/* HTTP code */}
                      <span className={`text-right text-xs font-mono font-semibold ${
                        c.status_code != null
                          ? rowState === "down" ? "text-red-400" : rowState === "slow" ? "text-amber-400" : "text-emerald-400"
                          : "text-zinc-600"
                      }`}>
                        {c.status_code ?? "—"}
                      </span>
                      {/* Response time — amber when slow */}
                      <span className={`text-right text-xs tabular-nums font-medium ${
                        rowState === "slow" ? "text-amber-400 font-bold"
                        : c.response_time_ms > 1000 ? "text-red-400"
                        : c.response_time_ms > 500 ? "text-yellow-400"
                        : "text-zinc-300"
                      }`}>
                        {formatCheckLatency(c.response_time_ms, c.latency_us)}
                        {rowState === "slow" && <span className="ml-1 text-[10px] text-amber-500/70">⚠</span>}
                      </span>
                      {/* Message */}
                      <span className={`truncate text-xs ${
                        rowState === "down" ? "text-red-400/80"
                        : rowState === "slow" ? "text-amber-400/70"
                        : "text-zinc-600"
                      }`} title={c.error_message ?? undefined}>
                        {rowState === "down"
                          ? (c.error_message ?? "Check failed")
                          : rowState === "slow"
                          ? (c.error_message ?? "Response exceeded threshold")
                          : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {checkPagination && checkPagination.total_pages > 1 && (
              <PaginationBar pagination={checkPagination} onChange={(p) => setCheckPage(p)} />
            )}
          </section>

        </div>
      </main>
    </>
  );
}

export default function MonitorDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-full bg-black" />}>
      <MonitorDetailPageInner />
    </Suspense>
  );
}
