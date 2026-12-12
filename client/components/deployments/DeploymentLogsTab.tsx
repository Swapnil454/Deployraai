"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Search,
  RefreshCw,
  Download,
  Copy,
  Check,
  ChevronDown,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Terminal,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  Info,
  Pause,
  Play,
  ExternalLink,
  Layers,
} from "lucide-react";

export interface DeploymentLogEntry {
  level: "info" | "warning" | "error" | "success";
  step?: string;
  message: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

const STEP_LABELS: Record<string, string> = {
  validation: "Validate",
  provider_connection: "Connect",
  env_setup: "Env Setup",
  project_create: "Create",
  project_update: "Update",
  deploy_trigger: "Deploy",
  health_check: "Health",
  system: "System",
  init: "Init",
  rollback: "Rollback",
};

function formatStepLabel(step?: string) {
  if (!step) return "General";
  return STEP_LABELS[step] || step.replace(/[_-]+/g, " ");
}

function formatTime(ts: string) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-US", {
    hour12: true,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getSolidLevelBadge(level: DeploymentLogEntry["level"]) {
  switch (level) {
    case "error":
      return "bg-red-600 text-white";
    case "warning":
      return "bg-amber-500 text-black";
    case "success":
      return "bg-emerald-600 text-white";
    default:
      return "bg-[#27272e] text-zinc-100";
  }
}

export function DeploymentLogsTab({
  deployment,
  onRefresh,
}: {
  deployment: any;
  onRefresh?: () => Promise<void> | void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState<"all" | "info" | "warning" | "error" | "success">("all");
  const [stepFilter, setStepFilter] = useState<string>("all");
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
  const [expandAllMeta, setExpandAllMeta] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedRow, setCopiedRow] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const logViewportRef = useRef<HTMLDivElement>(null);

  const logs: DeploymentLogEntry[] = useMemo(() => {
    return Array.isArray(deployment?.logs) ? deployment.logs : [];
  }, [deployment?.logs]);

  const isRunning = deployment?.status === "running" || deployment?.status === "queued";

  // `/` shortcut focuses log search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if (e.key === "/" && !isInput) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === searchRef.current) {
        setSearchQuery("");
        searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Scroll to bottom when new logs arrive if autoScroll active
  useEffect(() => {
    if (autoScroll && isRunning && logViewportRef.current) {
      logViewportRef.current.scrollTop = logViewportRef.current.scrollHeight;
    }
  }, [logs.length, autoScroll, isRunning]);

  const counts = useMemo(() => {
    let info = 0;
    let warning = 0;
    let error = 0;
    let success = 0;
    for (const l of logs) {
      if (l.level === "error") error++;
      else if (l.level === "warning") warning++;
      else if (l.level === "success") success++;
      else info++;
    }
    return { total: logs.length, info, warning, error, success };
  }, [logs]);

  const availableSteps = useMemo(() => {
    const seen = new Set<string>();
    for (const l of logs) {
      if (l.step) seen.add(l.step);
    }
    return Array.from(seen);
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs
      .map((entry, idx) => ({ entry, idx }))
      .filter(({ entry }) => {
        if (levelFilter !== "all" && entry.level !== levelFilter) return false;
        if (stepFilter !== "all" && (entry.step || "") !== stepFilter) return false;
        if (q) {
          const msgMatch = (entry.message || "").toLowerCase().includes(q);
          const stepMatch = (entry.step || "").toLowerCase().includes(q);
          const metaMatch = entry.metadata
            ? JSON.stringify(entry.metadata).toLowerCase().includes(q)
            : false;
          if (!msgMatch && !stepMatch && !metaMatch) return false;
        }
        return true;
      });
  }, [logs, levelFilter, stepFilter, searchQuery]);

  const toggleRowMeta = (idx: number) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleExpandAllMeta = () => {
    if (expandAllMeta) {
      setExpandedRows(new Set());
      setExpandAllMeta(false);
    } else {
      const next = new Set<number>();
      logs.forEach((l, i) => {
        if (l.metadata && Object.keys(l.metadata).length > 0) next.add(i);
      });
      setExpandedRows(next);
      setExpandAllMeta(true);
    }
  };

  const handleManualRefresh = async () => {
    if (!onRefresh) return;
    try {
      setRefreshing(true);
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleCopyAll = () => {
    const text = filteredLogs
      .map(
        ({ entry }) =>
          `[${formatTime(entry.timestamp)}] [${entry.level.toUpperCase()}] [${formatStepLabel(entry.step)}] ${entry.message}`
      )
      .join("\n");
    navigator.clipboard.writeText(text);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 1600);
  };

  const handleDownloadLogs = () => {
    const text = logs
      .map(
        (entry) =>
          `[${new Date(entry.timestamp).toISOString()}] [${entry.level.toUpperCase()}] [${entry.step || "general"}] ${entry.message}${
            entry.metadata ? ` | ${JSON.stringify(entry.metadata)}` : ""
          }`
      )
      .join("\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `deployment-${deployment?._id || "logs"}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copySingleLine = (idx: number, entry: DeploymentLogEntry) => {
    const text = `[${formatTime(entry.timestamp)}] [${formatStepLabel(entry.step)}] ${entry.message}`;
    navigator.clipboard.writeText(text);
    setCopiedRow(idx);
    setTimeout(() => setCopiedRow(null), 1500);
  };

  const scrollToEdge = (edge: "top" | "bottom") => {
    if (!logViewportRef.current) return;
    logViewportRef.current.scrollTo({
      top: edge === "top" ? 0 : logViewportRef.current.scrollHeight,
      behavior: "smooth",
    });
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Top Filter & Toolbar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search log messages, build steps, or metadata..."
            className="w-full bg-[#141417] border border-zinc-800 focus:border-zinc-600 rounded-xl pl-11 pr-12 py-3 text-[14px] text-white placeholder:text-zinc-500 outline-none transition-colors"
          />
          <kbd className="absolute right-3.5 top-1/2 -translate-y-1/2 px-2 py-0.5 text-[12px] font-semibold text-zinc-200 bg-[#232329] border border-zinc-700 rounded-md">
            /
          </kbd>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleExpandAllMeta}
            className="inline-flex items-center gap-2 px-3.5 py-3 rounded-xl bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 text-[13px] font-semibold text-white transition-colors"
          >
            <Layers className="h-4 w-4" />
            {expandAllMeta ? "Collapse Meta" : "Expand Meta"}
          </button>

          <button
            type="button"
            onClick={handleCopyAll}
            className="inline-flex items-center gap-2 px-3.5 py-3 rounded-xl bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 text-[13px] font-semibold text-white transition-colors"
          >
            {copiedAll ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            {copiedAll ? "Copied" : "Copy All"}
          </button>

          <button
            type="button"
            onClick={handleDownloadLogs}
            className="inline-flex items-center gap-2 px-3.5 py-3 rounded-xl bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 text-[13px] font-semibold text-white transition-colors"
          >
            <Download className="h-4 w-4" /> Export
          </button>

          {onRefresh && (
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white hover:bg-zinc-200 text-black text-[13px] font-semibold transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-800 bg-[#141417] px-5 py-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-zinc-400 mb-1.5">
            <span>Total Events</span>
            <Terminal className="h-4 w-4 text-zinc-500" />
          </div>
          <div className="text-2xl font-bold text-white tabular-nums">{counts.total}</div>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#141417] px-5 py-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-zinc-400 mb-1.5">
            <span>Errors</span>
            <XCircle className={`h-4 w-4 ${counts.error > 0 ? "text-red-500" : "text-zinc-500"}`} />
          </div>
          <div className={`text-2xl font-bold tabular-nums ${counts.error > 0 ? "text-red-400" : "text-white"}`}>
            {counts.error}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#141417] px-5 py-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-zinc-400 mb-1.5">
            <span>Warnings</span>
            <AlertTriangle className={`h-4 w-4 ${counts.warning > 0 ? "text-amber-400" : "text-zinc-500"}`} />
          </div>
          <div className={`text-2xl font-bold tabular-nums ${counts.warning > 0 ? "text-amber-300" : "text-white"}`}>
            {counts.warning}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#141417] px-5 py-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-zinc-400 mb-1.5">
            <span>Pipeline Status</span>
            <CheckCircle2 className="h-4 w-4 text-zinc-500" />
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span
              className={`inline-block w-2.5 h-2.5 rounded-full ${
                deployment?.status === "failed"
                  ? "bg-red-500"
                  : isRunning
                    ? "bg-amber-400"
                    : "bg-emerald-500"
              }`}
            />
            <span className="text-[19px] font-bold text-white capitalize">
              {deployment?.status === "success" ? "Ready" : deployment?.status || "Unknown"}
            </span>
          </div>
        </div>
      </div>

      {/* Main Logs Card */}
      <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden">
        {/* Card Header: Level + Step Filter Pills */}
        <div className="px-6 py-4 bg-[#1a1a20] border-b border-zinc-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: "All", count: counts.total },
                { id: "info", label: "Info", count: counts.info },
                { id: "success", label: "Success", count: counts.success },
                { id: "warning", label: "Warning", count: counts.warning },
                { id: "error", label: "Error", count: counts.error },
              ] as const
            ).map((lvl) => (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setLevelFilter(lvl.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
                  levelFilter === lvl.id
                    ? "bg-white text-black"
                    : "bg-[#232329] text-zinc-200 hover:bg-[#2d2d35]"
                }`}
              >
                <span>{lvl.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[11px] tabular-nums ${
                    levelFilter === lvl.id ? "bg-zinc-200 text-black" : "bg-[#141417] text-zinc-300"
                  }`}
                >
                  {lvl.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isRunning && (
              <button
                type="button"
                onClick={() => setAutoScroll((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] text-[12px] font-semibold text-white"
              >
                {autoScroll ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {autoScroll ? "Auto-Scroll On" : "Auto-Scroll Paused"}
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollToEdge("top")}
              className="p-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] text-zinc-200"
              title="Scroll to top"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollToEdge("bottom")}
              className="p-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] text-zinc-200"
              title="Scroll to bottom"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
            {deployment?.providerLogsUrl && (
              <a
                href={deployment.providerLogsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 text-[12px] font-semibold text-white"
              >
                Provider Logs <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* Step Filter Sub-Bar */}
        {availableSteps.length > 0 && (
          <div className="px-6 py-3 bg-[#18181d] border-b border-zinc-800 flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-semibold text-zinc-400 mr-1 uppercase tracking-wide">
              Steps:
            </span>
            <button
              type="button"
              onClick={() => setStepFilter("all")}
              className={`px-2.5 py-1 rounded-md text-[12px] font-semibold transition-colors ${
                stepFilter === "all"
                  ? "bg-white text-black"
                  : "bg-[#232329] text-zinc-200 hover:bg-[#2d2d35]"
              }`}
            >
              All Steps
            </button>
            {availableSteps.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStepFilter(st)}
                className={`px-2.5 py-1 rounded-md text-[12px] font-semibold transition-colors ${
                  stepFilter === st
                    ? "bg-white text-black"
                    : "bg-[#232329] text-zinc-200 hover:bg-[#2d2d35]"
                }`}
              >
                {formatStepLabel(st)}
              </button>
            ))}
          </div>
        )}

        {/* Log Rows */}
        <div
          ref={logViewportRef}
          className="bg-[#101013] max-h-[680px] overflow-y-auto sidebar-scrollbar divide-y divide-zinc-800/60"
        >
          {filteredLogs.length === 0 ? (
            <div className="px-6 py-16 text-center space-y-2">
              <Info className="h-7 w-7 text-zinc-500 mx-auto" />
              <div className="text-[15px] font-semibold text-white">No matching log lines</div>
              <div className="text-[13px] text-zinc-400">
                {logs.length === 0
                  ? "No log output has been recorded for this deployment yet."
                  : "Try adjusting your search query or level/step filters."}
              </div>
            </div>
          ) : (
            filteredLogs.map(({ entry, idx }) => {
              const hasMeta = Boolean(entry.metadata && Object.keys(entry.metadata).length > 0);
              const isMetaOpen = expandedRows.has(idx);
              const rowBg =
                entry.level === "error"
                  ? "bg-red-950/20 hover:bg-red-950/35"
                  : entry.level === "warning"
                    ? "bg-amber-950/15 hover:bg-amber-950/25"
                    : "hover:bg-[#1a1a20]";

              return (
                <div key={idx} className={`transition-colors ${rowBg}`}>
                  <div className="px-5 py-3 flex items-start gap-3.5 text-[14px]">
                    {/* Line Number */}
                    <span className="w-8 text-right text-[12px] font-medium text-zinc-500 tabular-nums pt-0.5 shrink-0 select-none">
                      {idx + 1}
                    </span>

                    {/* Timestamp */}
                    <span
                      className="w-[96px] text-[13px] font-medium text-zinc-400 tabular-nums pt-0.5 shrink-0"
                      title={new Date(entry.timestamp).toISOString()}
                    >
                      {formatTime(entry.timestamp)}
                    </span>

                    {/* Level Solid Badge */}
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide shrink-0 mt-0.5 ${getSolidLevelBadge(
                        entry.level
                      )}`}
                    >
                      {entry.level === "warning" ? "WARN" : entry.level}
                    </span>

                    {/* Step Solid Badge */}
                    <span className="px-2.5 py-0.5 rounded-md bg-[#232329] text-zinc-100 text-[12px] font-semibold shrink-0 mt-0.5 max-w-[140px] truncate">
                      {formatStepLabel(entry.step)}
                    </span>

                    {/* Message */}
                    <div className="flex-1 min-w-0 text-zinc-100 leading-relaxed break-words whitespace-pre-wrap">
                      {entry.message}
                    </div>

                    {/* Controls */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {hasMeta && (
                        <button
                          type="button"
                          onClick={() => toggleRowMeta(idx)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#232329] hover:bg-[#2d2d35] text-[12px] font-semibold text-zinc-200 transition-colors"
                        >
                          {isMetaOpen ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                          Meta
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => copySingleLine(idx, entry)}
                        className="p-1.5 rounded-md bg-[#1a1a20] hover:bg-[#27272e] text-zinc-300 hover:text-white transition-colors"
                        title="Copy log line"
                      >
                        {copiedRow === idx ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Metadata Inspector */}
                  {hasMeta && isMetaOpen && (
                    <div className="px-5 pb-3.5 pl-[156px]">
                      <pre className="p-3.5 rounded-xl bg-[#141417] border border-zinc-800 text-[12.5px] font-[ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace] text-zinc-200 overflow-x-auto sidebar-scrollbar">
                        {JSON.stringify(entry.metadata, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
