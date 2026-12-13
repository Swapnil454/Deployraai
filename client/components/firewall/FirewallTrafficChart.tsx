"use client";

import React, { useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { FirewallBundle } from "./types";

interface FirewallTrafficChartProps {
  bundle: FirewallBundle;
  loading?: boolean;
  headerLeft?: React.ReactNode;
}

const SERIES = [
  { key: "allow", label: "Allowed", color: "#3b82f6" },
  { key: "deny", label: "Denied", color: "#ef4444" },
  { key: "challenge", label: "Challenged", color: "#f59e0b" },
  { key: "log", label: "Logged", color: "#a855f7" },
  { key: "rate_limit", label: "Rate Limited", color: "#14b8a6" },
] as const;

function formatCompact(n: number): string {
  if (!n) return "-";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function getLocalUtcOffsetLabel(): string {
  const mins = -new Date().getTimezoneOffset();
  const sign = mins >= 0 ? "+" : "-";
  const abs = Math.abs(mins);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${sign}${h}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
}

export function FirewallTrafficChart({ bundle, loading, headerLeft }: FirewallTrafficChartProps) {
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const tzLabel = useMemo(() => getLocalUtcOffsetLabel(), []);

  const chartData = useMemo(() => {
    const rows = bundle.timeseries || [];
    if (rows.length === 0) return [];
    const spanMs = rows.length > 1 ? rows[rows.length - 1].timestamp - rows[0].timestamp : 0;
    const daily = spanMs > 2 * 86400_000;
    return rows.map((r) => ({
      ...r,
      label:
        r.label ||
        (daily
          ? new Date(r.timestamp).toLocaleDateString([], { month: "short", day: "numeric" })
          : new Date(r.timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })),
    }));
  }, [bundle.timeseries]);

  const toggleSeries = (key: string) => {
    setHidden((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="flex flex-col rounded-xl border border-zinc-800 bg-[#141417] p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          {headerLeft}
          {SERIES.map((s) => {
            const val = bundle.totalsByAction[s.key] || 0;
            const isHidden = Boolean(hidden[s.key]);
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggleSeries(s.key)}
                className={`inline-flex items-center gap-2 text-left transition-opacity ${
                  isHidden ? "opacity-40" : "opacity-100"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="text-[13.5px] font-medium text-zinc-200">{s.label}</span>
                <span className="text-[13.5px] font-medium text-zinc-400 tabular-nums">
                  {formatCompact(val)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {loading && <span className="text-[12px] text-zinc-400">Updating...</span>}
          <span className="text-[12px] font-medium text-zinc-500">{tzLabel}</span>
          <span className="rounded-md border border-zinc-800 bg-[#101013] px-2.5 py-0.5 text-[11.5px] font-medium text-zinc-300">
            {bundle.source === "firewall_events"
              ? "Live WAF"
              : bundle.source === "spans-traffic"
                ? "HTTP Spans"
                : "Idle"}
          </span>
        </div>
      </div>

      <div className="h-[260px] w-full min-w-0">
        {chartData.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-zinc-800 text-[14px] text-zinc-500">
            No HTTP or Firewall request samples in this window yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={260} minWidth={0}>
            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                {SERIES.map((s) => (
                  <linearGradient key={s.key} id={`fw_grad_${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={s.color} stopOpacity={0.25} />
                    <stop offset="95%" stopColor={s.color} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid stroke="#222229" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#71717a"
                fontSize={12}
                tickLine={false}
                axisLine={false}
                minTickGap={32}
              />
              <YAxis
                stroke="#71717a"
                fontSize={12}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#101013",
                  border: "1px solid #27272a",
                  borderRadius: "8px",
                  fontSize: "13px",
                  color: "#f4f4f5",
                }}
                labelStyle={{ color: "#a1a1aa", marginBottom: "4px" }}
              />
              {SERIES.map(
                (s) =>
                  !hidden[s.key] && (
                    <Area
                      key={s.key}
                      type="monotone"
                      dataKey={s.key}
                      name={s.label}
                      stroke={s.color}
                      strokeWidth={1.75}
                      fill={`url(#fw_grad_${s.key})`}
                      isAnimationActive={false}
                    />
                  )
              )}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
