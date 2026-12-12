"use client";

import Link from "next/link";
import { useState } from "react";
import { HelpCircle, Plus, Search, X } from "lucide-react";
import { appendWorkspaceQuery } from "../workspaceApi";

export interface SelectableMonitor {
  id: string;
  url: string | null;
  target_host: string | null;
  dns_hostname: string | null;
  monitor_type: string;
  status: string;
}

export interface SelectedMonitorConfig {
  display_name: string;
  description: string;
}

interface MonitorSelectionListProps {
  monitors: SelectableMonitor[];
  selectedMap: Record<string, SelectedMonitorConfig>;
  showValidationErrors?: boolean;
  onToggleMonitor: (monitor: SelectableMonitor) => void;
  onUpdateField: (
    monitorId: string,
    field: keyof SelectedMonitorConfig,
    value: string
  ) => void;
  workspaceId?: string | null;
}

function StatusIndicator({ status }: { status: string }) {
  const cls =
    status === "up"
      ? "bg-emerald-500"
      : status === "down"
        ? "bg-red-500"
        : status === "paused"
          ? "bg-zinc-500"
          : "bg-amber-500";
  return <span className={`h-2 w-2 shrink-0 rounded-full ${cls}`} />;
}

/**
 * Splits status-page monitors into two clear sections:
 * 1) Active selected monitors with inline Display Title + ? Hover Description inputs.
 * 2) Searchable available monitors list to add with one click.
 */
export default function MonitorSelectionList({
  monitors,
  selectedMap,
  showValidationErrors = false,
  onToggleMonitor,
  onUpdateField,
  workspaceId = null,
}: MonitorSelectionListProps) {
  const [availableQuery, setAvailableQuery] = useState("");

  const monitorById = new Map(monitors.map((m) => [m.id, m]));
  const selectedIds = Object.keys(selectedMap).filter((id) => monitorById.has(id));
  const availableMonitors = monitors.filter((m) => {
    if (selectedMap[m.id]) return false;
    const target = (m.url || m.target_host || m.dns_hostname || "").toLowerCase();
    return (
      !availableQuery ||
      target.includes(availableQuery.toLowerCase()) ||
      m.monitor_type.toLowerCase().includes(availableQuery.toLowerCase())
    );
  });

  if (monitors.length === 0) {
    return (
      <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
        <div className="border-b border-zinc-700/75 bg-[#202025] px-5 py-3">
          <h2 className="text-[13.5px] font-semibold text-white">
            2. Monitors on status page
          </h2>
        </div>
        <div className="px-5 py-12 text-center text-[13px] text-zinc-500">
          You haven&apos;t created any monitors yet.{" "}
          <Link
            href={appendWorkspaceQuery("/dashboard/uptime-cron/monitoring/new", workspaceId)}
            className="font-medium text-white underline underline-offset-4"
          >
            Create a monitor first
          </Link>
          .
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* ── Active Selected Monitors Table ── */}
      <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-700/75 bg-[#202025] px-5 py-3.5">
          <div>
            <h2 className="text-[13.5px] font-semibold text-white">
              2. Displayed services
            </h2>
            <p className="mt-0.5 text-[12px] text-zinc-400">
              Set the public display title and optional hover description (shown inside the <code className="text-zinc-300">?</code> tooltip) for each service.
            </p>
          </div>
          <span className="rounded-md bg-[#2a2a32] px-2.5 py-1 font-mono text-[11.5px] font-semibold tabular-nums text-white">
            {selectedIds.length} selected
          </span>
        </div>

        {selectedIds.length === 0 ? (
          <div className="px-5 py-9 text-center text-[13px] text-zinc-400">
            No monitors selected yet. Click <span className="font-medium text-zinc-200">+ Add</span> on any monitor below.
          </div>
        ) : (
          <div>
            {/* Desktop Column Labels */}
            <div className="hidden lg:grid lg:grid-cols-[minmax(220px,0.9fr)_minmax(200px,0.9fr)_minmax(260px,1.2fr)_36px] items-center gap-4 border-b border-zinc-800/90 bg-[#1b1b20] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <span>Source Monitor</span>
              <span>
                Display Title <span className="text-red-400">*</span>
              </span>
              <span className="flex items-center gap-1">
                <span>Hover Description (</span>
                <HelpCircle className="h-3 w-3 text-zinc-400" />
                <span>)</span>
                <span className="text-red-400">*</span>
              </span>
              <span />
            </div>

            <div className="divide-y divide-zinc-800/90">
              {selectedIds.map((id) => {
                const m = monitorById.get(id)!;
                const config = selectedMap[id];
                const target = m.url || m.target_host || m.dns_hostname || "Unknown target";

                return (
                  <div
                    key={id}
                    className="grid grid-cols-1 items-center gap-3 px-5 py-3 transition-colors hover:bg-[#1f1f24] lg:grid-cols-[minmax(220px,0.9fr)_minmax(200px,0.9fr)_minmax(260px,1.2fr)_36px] lg:gap-4"
                  >
                    {/* Source Monitor */}
                    <div className="flex min-w-0 items-center gap-2.5">
                      <StatusIndicator status={m.status} />
                      <span
                        className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-zinc-100"
                        title={target}
                      >
                        {target}
                      </span>
                      <span className="shrink-0 rounded-md bg-[#242429] px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wide text-zinc-200">
                        {m.monitor_type}
                      </span>
                    </div>

                    {/* Display Title */}
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-medium text-zinc-400 lg:hidden">
                        Display Title <span className="text-red-400">*</span>
                      </span>
                      <input
                        type="text"
                        value={config.display_name}
                        onChange={(e) =>
                          onUpdateField(id, "display_name", e.target.value)
                        }
                        placeholder="e.g. Render Dashboard"
                        className={`h-9 w-full rounded-md border bg-[#111114] px-3 text-[13px] text-white placeholder-zinc-500 outline-none transition-colors ${
                          showValidationErrors && !config.display_name.trim()
                            ? "border-red-500/70 focus:border-red-400"
                            : "border-zinc-700/80 focus:border-zinc-500"
                        }`}
                      />
                    </label>

                    {/* Hover Description */}
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-medium text-zinc-400 lg:hidden">
                        Hover Description <span className="text-red-400">*</span>
                      </span>
                      <input
                        type="text"
                        value={config.description}
                        onChange={(e) =>
                          onUpdateField(id, "description", e.target.value)
                        }
                        placeholder="e.g. Public web dashboard & API gateway"
                        className={`h-9 w-full rounded-md border bg-[#111114] px-3 text-[13px] text-white placeholder-zinc-500 outline-none transition-colors ${
                          showValidationErrors && !config.description.trim()
                            ? "border-red-500/70 focus:border-red-400"
                            : "border-zinc-700/80 focus:border-zinc-500"
                        }`}
                      />
                    </label>

                    {/* Remove Button */}
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onToggleMonitor(m)}
                        title="Remove from status page"
                        aria-label={`Remove ${target}`}
                        className="grid h-8 w-8 place-items-center rounded-md border border-transparent text-zinc-400 transition-colors hover:border-[#361b1e] hover:bg-[#191112] hover:text-red-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* ── Available Monitors Picker ── */}
      <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-zinc-700/75 bg-[#202025] px-5 py-3.5 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-[13px] font-semibold text-zinc-100">
              Add monitors
            </h3>
            <p className="text-[12px] text-zinc-400">
              Click any monitor below to add it to this status page.
            </p>
          </div>

          <label className="flex h-8.5 w-full max-w-xs items-center gap-2 rounded-md border border-zinc-700/80 bg-[#111114] px-2.5 focus-within:border-zinc-500">
            <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <input
              type="text"
              value={availableQuery}
              onChange={(e) => setAvailableQuery(e.target.value)}
              placeholder="Search available monitors…"
              className="w-full bg-transparent text-[12.5px] text-white placeholder-zinc-500 outline-none"
            />
          </label>
        </div>

        {availableMonitors.length === 0 ? (
          <div className="px-5 py-8 text-center text-[12.5px] text-zinc-400">
            {availableQuery
              ? "No available monitors match your search."
              : "All monitors are already added to this status page."}
          </div>
        ) : (
          <div className="grid max-h-72 grid-cols-1 divide-y divide-zinc-800/90 overflow-y-auto md:grid-cols-2 md:divide-y-0">
            {availableMonitors.map((m) => {
              const target = m.url || m.target_host || m.dns_hostname || "Unknown target";
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onToggleMonitor(m)}
                  className="group flex items-center justify-between gap-3 border-b border-zinc-800/90 px-5 py-2.5 text-left transition-colors hover:bg-[#1f1f24] md:odd:border-r md:odd:border-r-zinc-800/90"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <StatusIndicator status={m.status} />
                    <span className="truncate text-[13px] text-zinc-200 group-hover:text-white">
                      {target}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="rounded-md bg-[#242429] px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wide text-zinc-200">
                      {m.monitor_type}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#2a2a32] px-2.5 py-1 text-[11.5px] font-medium text-white transition-colors group-hover:bg-white group-hover:text-black">
                      <Plus className="h-3 w-3" />
                      Add
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
