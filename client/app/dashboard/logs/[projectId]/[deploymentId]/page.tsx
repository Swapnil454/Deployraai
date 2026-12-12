"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft, Search, Download, Loader2, RefreshCw,
  ChevronDown, CheckCircle2, XCircle, AlertCircle,
  Circle, Pause, Play, Copy, Check, GitBranch, Clock, Terminal,
  MoreHorizontal, Info, ExternalLink, Crosshair, Settings,
  ArrowUp, ArrowDown, AlignLeft, ChevronRight
} from "lucide-react";

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────
interface LogEntry {
  level: "info" | "warning" | "error" | "success";
  step: string;
  message: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

type MenuPosition = { top: number; left: number };

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────
function formatTimestamp(ts: string) {
  const d = new Date(ts);
  return d.toLocaleTimeString("en-US", { hour12: true, hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function getStepLabel(step: string) {
  const map: Record<string, string> = {
    validation: "validate",
    provider_connection: "connect",
    env_setup: "env",
    project_create: "create",
    project_update: "update",
    deploy_trigger: "deploy",
    health_check: "health",
    system: "system",
    init: "init",
    rollback: "rollback",
  };
  return map[step] || step;
}

// Highlight known patterns in log messages
function highlightMessage(msg: string) {
  let highlighted = msg.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" class="text-blue-400 underline-offset-2 hover:underline cursor-pointer">$1</a>');
  
  highlighted = highlighted.replace(/<[^>]+>|\b(ERROR|FAILED|SUCCESS|READY|WARNING|WARN)\b|\b(\d{3})\b/gi, (match, keyword, codeStr) => {
    if (keyword) {
      const kw = keyword.toUpperCase();
      if (kw === 'ERROR' || kw === 'FAILED') return `<span class="text-red-400 font-semibold">${match}</span>`;
      if (kw === 'SUCCESS' || kw === 'READY') return `<span class="text-emerald-400 font-semibold">${match}</span>`;
      if (kw === 'WARNING' || kw === 'WARN') return `<span class="text-yellow-400 font-semibold">${match}</span>`;
      return match;
    }
    if (codeStr) {
      const code = parseInt(codeStr);
      if (code >= 200 && code < 300) return `<span class="text-emerald-400 font-mono">${match}</span>`;
      if (code >= 400) return `<span class="text-red-400 font-mono">${match}</span>`;
      return match;
    }
    return match; // HTML tag, unchanged
  });

  return highlighted;
}

// ─────────────────────────────────────────────
// Single log line component
// ─────────────────────────────────────────────
const LogLine = React.memo(({ log, index, isHighlighted, globalExpanded }: { log: LogEntry; index: number; isHighlighted?: boolean; globalExpanded?: boolean }) => {
  const [expanded, setExpanded] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    if (globalExpanded !== undefined) {
      setExpanded(globalExpanded);
    }
  }, [globalExpanded]);
  const [isTimeHovered, setIsTimeHovered] = useState(false);
  const [isIconHovered, setIsIconHovered] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  
  const hasMetadata = log.metadata && Object.keys(log.metadata).length > 0;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isMenuOpen]);

  useEffect(() => {
    if (isHighlighted) {
      document.getElementById(`log-${index}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [isHighlighted, index]);

  const tzOffset = -new Date().getTimezoneOffset();
  const tzSign = tzOffset >= 0 ? "+" : "-";
  const tzHours = Math.floor(Math.abs(tzOffset) / 60);
  const tzMins = Math.abs(tzOffset) % 60;
  const tzLabel = `GMT${tzSign}${tzHours}${tzMins ? ":" + tzMins.toString().padStart(2, "0") : ""}:`;

  const isActive = isHovered || isMenuOpen;

  const getRowStyles = () => {
    if (isHighlighted) {
      return {
        backgroundColor: "#23232e",
        boxShadow: "inset 0 1px 0 #52525b, inset 0 -1px 0 #52525b",
      };
    }
    if (log.level === "error") {
      return {
        backgroundColor: isActive ? "#2d161a" : "#221215",
        boxShadow: "inset 0 1px 0 #9f1239, inset 0 -1px 0 #9f1239",
      };
    }
    if (log.level === "warning") {
      return {
        backgroundColor: isActive ? "#2a2310" : "#1f1a0c",
        boxShadow: "inset 0 1px 0 #a16207, inset 0 -1px 0 #a16207",
      };
    }
    if (isActive) {
      return {
        backgroundColor: "#18181f",
        boxShadow: "inset 0 1px 0 #27272a, inset 0 -1px 0 #27272a",
      };
    }
    return { backgroundColor: "transparent", boxShadow: "none" };
  };

  const handleCopyLine = () => {
    const textToCopy = `[${formatTimestamp(log.timestamp)}] [${getStepLabel(log.step)}] ${log.message}`;
    navigator.clipboard.writeText(textToCopy);
    setIsMenuOpen(false);
    window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: "Log line copied to clipboard", type: "success" } }));
  };

  const handleViewInContext = () => {
    window.open(`${window.location.pathname}?line=${index}`, '_blank');
    setIsMenuOpen(false);
  };

  return (
    <div
      id={`log-${index}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="flex flex-col transition-colors relative"
      style={{ 
        ...getRowStyles(),
        zIndex: isActive || isTimeHovered || isIconHovered ? 20 : 0
      }}
    >
      <div className="flex items-center gap-4 px-5 py-2 text-[15px] leading-6 font-mono w-full">
        {/* Icon column */}
        <div 
          className="w-5 shrink-0 flex items-center justify-center relative cursor-default"
          onMouseEnter={() => setIsIconHovered(true)}
          onMouseLeave={() => setIsIconHovered(false)}
          style={{ zIndex: isIconHovered ? 60 : 10 }}
        >
          {log.level === "error" ? (
            <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
          ) : log.level === "warning" ? (
            <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" />
          ) : (
            <div 
              className="flex items-center justify-center rounded-full transition-opacity text-white font-sans font-bold text-[11px] bg-[#272730] border border-zinc-600"
              style={{ 
                opacity: isActive ? 1 : 0, 
                width: 18, height: 18,
                lineHeight: 1
              }}
            >
              i
            </div>
          )}

          {/* Icon Tooltip */}
          <div 
            className="absolute z-[100] transition-opacity"
            style={{
              left: "100%", // Start immediately after the icon
              top: "50%",
              transform: "translateY(-50%)",
              marginLeft: "12px", // Small spacing
              opacity: isIconHovered ? 1 : 0,
              visibility: isIconHovered ? "visible" : "hidden",
              pointerEvents: isIconHovered ? "auto" : "none",
              filter: "drop-shadow(0 4px 6px rgba(0, 0, 0, 0.15))"
            }}
          >
            {/* Main Box */}
            <div 
              className="relative bg-white border border-[#e5e7eb] rounded shadow-lg z-10"
              style={{ padding: "6px 10px" }}
            >
              {/* Tooltip Arrow */}
              <div 
                className="absolute bg-white border-l border-t border-[#e5e7eb]"
                style={{
                  width: "8px",
                  height: "8px",
                  left: "-5px",
                  top: "50%",
                  marginTop: "-4px",
                  transform: "rotate(-45deg)",
                  zIndex: 1
                }}
              />
              
              {/* Text */}
              <div 
                className="relative z-10 font-mono text-[12px] font-medium text-black leading-none whitespace-nowrap"
                style={{ color: "#000000" }}
              >
                {log.level === "error" ? "ERROR" : log.level === "warning" ? "WARN" : "INFO"}
              </div>
            </div>
          </div>
        </div>

        {/* Timestamp with Tooltip */}
        <div 
          className="shrink-0 text-zinc-400 w-[112px] text-[14px] relative cursor-pointer"
          onMouseEnter={() => setIsTimeHovered(true)}
          onMouseLeave={() => setIsTimeHovered(false)}
        >
          <span className="block">{formatTimestamp(log.timestamp)}</span>
          
          {/* Tooltip Wrapper */}
          <div 
            className="absolute z-[100] transition-opacity"
            style={{
              left: "100%", // Start immediately after the timestamp
              top: "50%",   // "Center of that row" vertically
              transform: "translateY(-50%)",
              marginLeft: "12px", // Small spacing from the time text
              opacity: isTimeHovered ? 1 : 0,
              visibility: isTimeHovered ? "visible" : "hidden",
              pointerEvents: isTimeHovered ? "auto" : "none",
              filter: "drop-shadow(0 4px 6px rgba(0, 0, 0, 0.15))"
            }}
          >
            {/* Main Box */}
            <div 
              className="relative bg-white border border-[#e5e7eb] rounded z-10"
              style={{ padding: "6px 12px" }}
            >
              {/* Tooltip Arrow (inside main box to seamlessly cover border) */}
              <div 
                className="absolute bg-white border-l border-t border-[#e5e7eb]"
                style={{
                  width: "8px",
                  height: "8px",
                  left: "-5px",
                  top: "50%",
                  marginTop: "-4px",
                  transform: "rotate(-45deg)",
                  zIndex: 1
                }}
              />
              
              {/* Text Grid */}
              <div 
                className="relative z-10" 
                style={{ 
                  display: "grid", 
                  gridTemplateColumns: "auto 1fr", 
                  columnGap: "16px",
                  rowGap: "4px", 
                  whiteSpace: "nowrap", 
                  textAlign: "left", 
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace', 
                  fontSize: "11px", 
                  lineHeight: "1.4",
                  alignItems: "center" 
                }}
              >
                <span style={{ color: "#71717a" }}>{tzLabel}</span>
                <span style={{ color: "#18181b" }}>{new Date(log.timestamp).toLocaleString("en-US", { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).replace(/,/g, "")}</span>
                <span style={{ color: "#71717a" }}>UTC:</span>
                <span style={{ color: "#18181b" }}>{new Date(log.timestamp).toLocaleString("en-US", { timeZone: "UTC", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).replace(/,/g, "")}</span>
                <span style={{ color: "#71717a" }}>Timestamp:</span>
                <span style={{ color: "#18181b" }}>{new Date(log.timestamp).getTime()}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Step / Tag */}
        <div className="w-[155px] shrink-0">
          {log.step ? (
            <span className="inline-block max-w-full truncate px-2 py-0.5 rounded bg-[#18181d] border border-zinc-800 text-xs font-medium text-zinc-300 font-sans">
              {log.step}
            </span>
          ) : null}
        </div>

        {/* Message */}
        <div className="flex-1 min-w-0">
          <span
            className="break-words whitespace-pre-wrap"
            style={{
              color: log.level === "error" ? "#fecaca" :
                     log.level === "warning" ? "#fef08a" :
                     log.level === "success" ? "#86efac" : "#f4f4f5"
            }}
            dangerouslySetInnerHTML={{ __html: highlightMessage(log.message) }}
          />
          {hasMetadata && (
            <button
              onClick={() => setExpanded(e => !e)}
              className="ml-2.5 text-zinc-400 hover:text-white transition-colors text-xs font-sans font-medium inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#18181d] border border-zinc-800"
            >
              <ChevronDown className={`h-3 w-3 transition-transform ${expanded ? "rotate-180" : ""}`} />
              meta
            </button>
          )}
        </div>

        {/* Action Menu (3 dots) */}
        <div 
          className="shrink-0 w-8 flex items-center justify-end transition-opacity relative"
          style={{ opacity: isHovered || isMenuOpen ? 1 : 0 }}
          ref={menuRef}
        >
          <button 
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="text-zinc-500 hover:text-white transition-colors p-1 rounded hover:bg-zinc-800"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {isMenuOpen && (
            <div className="absolute top-full right-4 mt-1 w-[180px] bg-zinc-800 border border-zinc-700 rounded shadow-2xl z-50 py-1 font-sans text-zinc-200">
              <button
                onClick={handleCopyLine}
                className="w-full text-left px-3 py-1.5 text-[13px] hover:bg-zinc-700 flex items-center gap-2 transition-colors"
              >
                <Copy className="h-3.5 w-3.5 opacity-70" />
                <span>Copy log line</span>
              </button>
              <button
                onClick={handleViewInContext}
                className="w-full text-left px-3 py-1.5 text-[13px] hover:bg-zinc-700 flex items-center justify-between transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Crosshair className="h-3.5 w-3.5 opacity-70" />
                  <span>View in context</span>
                </div>
                <ExternalLink className="h-3 w-3 opacity-50" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Expanded Metadata */}
      {expanded && hasMetadata && (
        <div className="w-full pb-2.5" style={{ paddingLeft: "312px", paddingRight: "20px" }}>
          <pre className="p-3 border border-zinc-800 bg-[#141417] rounded-xl text-[13px] text-zinc-200 overflow-x-auto">
            {JSON.stringify(log.metadata, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
});
LogLine.displayName = "LogLine";

// ─────────────────────────────────────────────
// Main log viewer page
// ─────────────────────────────────────────────
export default function DeploymentLogViewerPage() {
  const router = useRouter();
  const params = useParams();
  const projectId = params.projectId as string;
  const deploymentId = params.deploymentId as string;

  const searchParams = useSearchParams();
  const highlightLine = searchParams.get("line");

  const [deployment, setDeployment] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [polling, setPolling] = useState(false);
  const [toast, setToast] = useState<{message: string, type: "success"|"error"} | null>(null);

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedLevels, setSelectedLevels] = useState<Set<string>>(new Set(["info", "success", "warning", "error"]));
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  // Auto-scroll "follow" mode
  const [following, setFollowing] = useState(true);
  const [copied, setCopied] = useState(false);
  
  // Action Menu State
  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false);
  const [actionMenuPosition, setActionMenuPosition] = useState<MenuPosition | null>(null);
  const actionMenuRef = useRef<HTMLDivElement>(null);
  const actionMenuPanelRef = useRef<HTMLDivElement>(null);

  // Status Menu State
  const [isStatusMenuOpen, setIsStatusMenuOpen] = useState(false);
  const [statusMenuPosition, setStatusMenuPosition] = useState<MenuPosition | null>(null);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const statusMenuPanelRef = useRef<HTMLDivElement>(null);
  const [isMounted, setIsMounted] = useState(false);
  
  const [globalExpanded, setGlobalExpanded] = useState(false);

  const getFixedMenuPosition = useCallback((anchor: HTMLElement | null, menuWidth: number): MenuPosition | null => {
    if (!anchor) return null;
    const rect = anchor.getBoundingClientRect();
    const viewportPadding = 8;
    return {
      top: rect.bottom + 8,
      left: Math.max(
        viewportPadding,
        Math.min(window.innerWidth - menuWidth - viewportPadding, rect.right - menuWidth)
      ),
    };
  }, []);

  const updateMenuPositions = useCallback(() => {
    if (isStatusMenuOpen) {
      setStatusMenuPosition(getFixedMenuPosition(statusMenuRef.current, 224));
    }
    if (isActionMenuOpen) {
      setActionMenuPosition(getFixedMenuPosition(actionMenuRef.current, 260));
    }
  }, [getFixedMenuPosition, isActionMenuOpen, isStatusMenuOpen]);

  const toggleStatusMenu = useCallback(() => {
    setIsActionMenuOpen(false);
    setActionMenuPosition(null);
    setIsStatusMenuOpen(open => {
      const nextOpen = !open;
      setStatusMenuPosition(nextOpen ? getFixedMenuPosition(statusMenuRef.current, 224) : null);
      return nextOpen;
    });
  }, [getFixedMenuPosition]);

  const toggleActionMenu = useCallback(() => {
    setIsStatusMenuOpen(false);
    setStatusMenuPosition(null);
    setIsActionMenuOpen(open => {
      const nextOpen = !open;
      setActionMenuPosition(nextOpen ? getFixedMenuPosition(actionMenuRef.current, 260) : null);
      return nextOpen;
    });
  }, [getFixedMenuPosition]);
  
  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        actionMenuRef.current &&
        !actionMenuRef.current.contains(target) &&
        !actionMenuPanelRef.current?.contains(target)
      ) {
        setIsActionMenuOpen(false);
        setActionMenuPosition(null);
      }
      if (
        statusMenuRef.current &&
        !statusMenuRef.current.contains(target) &&
        !statusMenuPanelRef.current?.contains(target)
      ) {
        setIsStatusMenuOpen(false);
        setStatusMenuPosition(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsActionMenuOpen(false);
        setIsStatusMenuOpen(false);
        setActionMenuPosition(null);
        setStatusMenuPosition(null);
      }
    };
    if (isActionMenuOpen || isStatusMenuOpen) document.addEventListener("mousedown", handleClickOutside);
    if (isActionMenuOpen || isStatusMenuOpen) document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isActionMenuOpen, isStatusMenuOpen]);

  useEffect(() => {
    if (!isActionMenuOpen && !isStatusMenuOpen) return;
    updateMenuPositions();
    window.addEventListener("resize", updateMenuPositions);
    window.addEventListener("scroll", updateMenuPositions, true);
    return () => {
      window.removeEventListener("resize", updateMenuPositions);
      window.removeEventListener("scroll", updateMenuPositions, true);
    };
  }, [isActionMenuOpen, isStatusMenuOpen, updateMenuPositions]);

  useEffect(() => {
    const handleShowToast = (e: any) => {
      setToast(e.detail);
      setTimeout(() => setToast(null), 3000);
    };
    window.addEventListener("show-toast", handleShowToast);
    return () => window.removeEventListener("show-toast", handleShowToast);
  }, []);

  const logContainerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const lastUpdated = useRef(Date.now());
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // ─────────────────────────
  // Debounce search
  // ─────────────────────────
  useEffect(() => {
    const now = Date.now();
    if (now - lastUpdated.current >= 1000) {
      setDebouncedSearch(searchQuery);
      lastUpdated.current = now;
      if (timerRef.current) clearTimeout(timerRef.current);
    } else {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setDebouncedSearch(searchQuery);
        lastUpdated.current = Date.now();
      }, 300);
    }
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [searchQuery]);

  // ─────────────────────────
  // Fetch deployment
  // ─────────────────────────
  const fetchDeployment = useCallback(async () => {
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/deployments/${deploymentId}`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setDeployment(data);
        return data;
      }
    } catch (err) {
      console.error(err);
    }
    return null;
  }, [deploymentId]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const data = await fetchDeployment();
      setLoading(false);
      // Start polling if deployment is still running
      if (data && (data.status === "running" || data.status === "queued")) {
        setPolling(true);
      }
    })();
  }, [fetchDeployment]);

  // ─────────────────────────
  // Live polling while running
  // ─────────────────────────
  useEffect(() => {
    if (polling) {
      pollIntervalRef.current = setInterval(async () => {
        const data = await fetchDeployment();
        if (data && data.status !== "running" && data.status !== "queued") {
          setPolling(false);
          if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        }
      }, 3000);
    }
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [polling, fetchDeployment]);

  // ─────────────────────────
  // Auto-scroll to bottom
  // ─────────────────────────
  useEffect(() => {
    if (following && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [deployment?.logs, following]);

  // Detect user scroll away from bottom → unfollow
  const handleScroll = useCallback(() => {
    const el = logContainerRef.current;
    if (!el) return;
    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setFollowing(isNearBottom);
  }, []);

  // ─────────────────────────
  // Filtered logs (memoized)
  // ─────────────────────────
  const allLogs: LogEntry[] = deployment?.logs || [];

  const filteredLogs = useMemo(() => {
    let result = allLogs.filter(log => {
      const matchesLevel = selectedLevels.has(log.level);
      const matchesSearch = !debouncedSearch ||
        log.message.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
        log.step.toLowerCase().includes(debouncedSearch.toLowerCase());
      return matchesLevel && matchesSearch;
    });
    
    if (sortOrder === "desc") {
      result = [...result].reverse();
    }
    return result;
  }, [allLogs, selectedLevels, debouncedSearch, sortOrder]);

  // Log counts by level
  const counts = useMemo(() => ({
    all: allLogs.length,
    info: allLogs.filter(l => l.level === "info").length,
    warning: allLogs.filter(l => l.level === "warning").length,
    error: allLogs.filter(l => l.level === "error").length,
    success: allLogs.filter(l => l.level === "success").length,
  }), [allLogs]);

  // ─────────────────────────
  // Download logs
  // ─────────────────────────
  const handleDownload = useCallback(() => {
    const text = allLogs.map(l =>
      `[${formatTimestamp(l.timestamp)}] [${l.level.toUpperCase().padEnd(7)}] [${l.step}] ${l.message}`
    ).join("\n");
    const blob = new Blob([text], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `deployment-logs-${deploymentId.slice(-8)}.txt`;
    a.click();
  }, [allLogs, deploymentId]);

  // Copy logs
  const handleCopy = useCallback(async () => {
    const text = filteredLogs.map(l =>
      `[${formatTimestamp(l.timestamp)}] [${l.level.toUpperCase()}] ${l.message}`
    ).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: "Visible logs copied to clipboard", type: "success" } }));
    } catch {}
  }, [filteredLogs]);

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+Shift+C or Cmd+Shift+C
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopy();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleCopy]);

  // ─────────────────────────
  // Render
  // ─────────────────────────
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black">
        <Loader2 className="h-7 w-7 animate-spin text-zinc-500" />
      </div>
    );
  }

  const isRunning = deployment?.status === "running" || deployment?.status === "queued";
  const isFailed = deployment?.status === "failed";
  const isSuccess = deployment?.status === "success" || deployment?.status === "completed";

  const statusIcon = isRunning
    ? <Loader2 className="h-3.5 w-3.5 animate-spin text-yellow-400" />
    : isSuccess
    ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
    : isFailed
    ? <XCircle className="h-3.5 w-3.5 text-red-400" />
    : <Circle className="h-3.5 w-3.5 text-zinc-500" />;

  const statusLabel = isRunning ? "Building" : isSuccess ? "Ready" : isFailed ? "Failed" : deployment?.status;

  const projectName = deployment?.projectId?.repoName || "Project";
  const branch = deployment?.source?.branch || "main";

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-black text-white overflow-hidden">
      {/* ── FILTER BAR ── */}
      <div className="relative z-[300] border-b border-zinc-800 bg-[#141417] shrink-0 px-5 py-3 flex flex-wrap lg:flex-nowrap items-center gap-3">
        {/* Left side: Branch, Date, Lines */}
        <div className="flex flex-wrap items-center gap-2.5 text-sm text-zinc-300 min-w-max">
          <button
            type="button"
            onClick={() => router.push(`/dashboard/logs/${projectId}`)}
            title="Back to Deployment Logs"
            className="flex items-center justify-center h-10 w-10 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] text-zinc-200 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <a 
            href={deployment?.projectId?.repoFullName ? `https://github.com/${deployment.projectId.repoFullName}/tree/${branch}` : "#"} 
            target={deployment?.projectId?.repoFullName ? "_blank" : "_self"}
            rel="noopener noreferrer"
            className="flex items-center gap-2 h-10 text-zinc-100 bg-[#232329] hover:bg-[#2d2d35] px-3 rounded-lg border border-zinc-700 transition-colors cursor-pointer font-medium"
          >
            <GitBranch className="h-4 w-4 text-zinc-400" />
            <span>{branch}</span>
          </a>

          <div className="flex items-center gap-2 h-10 bg-[#1a1a20] px-3 rounded-lg border border-zinc-800 text-zinc-300">
            <Clock className="h-4 w-4 text-zinc-400" />
            <span>{deployment?.createdAt ? new Date(deployment.createdAt).toLocaleString() : "—"}</span>
          </div>

          <div className="flex items-center gap-2 h-10 bg-[#232329] px-3 rounded-lg border border-zinc-700">
            <Terminal className="h-4 w-4 text-zinc-300" />
            <span className="text-white font-semibold">{filteredLogs.length} <span className="text-zinc-400 font-normal">lines</span></span>
          </div>
        </div>

        {/* Center: Search */}
        <div className={`relative flex-1 min-w-[200px] group border rounded-lg h-10 bg-[#1a1a20] transition-colors ${
          isSearchFocused ? 'border-zinc-400' : 'border-zinc-700 hover:border-zinc-500'
        }`}>
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
            <Search className={`h-4 w-4 transition-colors ${isSearchFocused ? 'text-white' : 'text-zinc-400'}`} />
          </div>
          <input
            type="text"
            placeholder="Search logs..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            style={{ paddingLeft: '42px' }}
            className="w-full h-full bg-transparent border-none outline-none pr-3 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-0 rounded-lg"
          />
        </div>

        {/* Right side: Status dropdown & actions */}
        <div className="relative z-[400] flex items-center gap-2.5 shrink-0">
          {/* Status Dropdown */}
          <div className="relative z-[410]" ref={statusMenuRef}>
            <button
              onClick={toggleStatusMenu}
              className={`flex items-center gap-2 px-3.5 h-10 border rounded-lg text-sm font-medium transition-colors ${
                isStatusMenuOpen ? 'border-zinc-400 bg-[#2d2d35] text-white' : 'border-zinc-700 bg-[#232329] text-zinc-100 hover:bg-[#2d2d35]'
              }`}
            >
              <div className="flex -space-x-1">
                <div className={`h-2.5 w-2.5 rounded-full border-2 border-[#232329] z-40 transition-colors ${selectedLevels.has("success") ? "bg-emerald-500" : "bg-zinc-700"}`} />
                <div className={`h-2.5 w-2.5 rounded-full border-2 border-[#232329] z-30 transition-colors ${selectedLevels.has("error") ? "bg-rose-500" : "bg-zinc-700"}`} />
                <div className={`h-2.5 w-2.5 rounded-full border-2 border-[#232329] z-20 transition-colors ${selectedLevels.has("warning") ? "bg-amber-500" : "bg-zinc-700"}`} />
                <div className={`h-2.5 w-2.5 rounded-full border-2 border-[#232329] z-10 transition-colors ${selectedLevels.has("info") ? "bg-zinc-400" : "bg-zinc-700"}`} />
              </div>
              Status {selectedLevels.size}/4
              <ChevronDown className="h-4 w-4 text-zinc-400" />
            </button>
          </div>
          
          <div className="relative z-[410]" ref={actionMenuRef}>
            <button
              onClick={toggleActionMenu}
              className={`w-10 h-10 border rounded-lg transition-colors flex items-center justify-center ${
                isActionMenuOpen ? 'border-zinc-400 bg-[#2d2d35] text-white' : 'border-zinc-700 bg-[#232329] text-zinc-200 hover:bg-[#2d2d35] hover:text-white'
              }`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ── LOG OUTPUT ── */}
      <div
        ref={logContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto bg-black font-mono"
        style={{ scrollbarWidth: "thin", scrollbarColor: "#27272a transparent" }}
      >
        {filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-zinc-400">
            <Terminal className="h-12 w-12 opacity-40" />
            {isRunning ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
                <p className="text-base">Waiting for logs…</p>
              </div>
            ) : (
              <p className="text-base">
                {allLogs.length === 0 ? "No logs recorded for this deployment." : "No logs match your filter."}
              </p>
            )}
          </div>
        ) : (
          <div className="py-3 divide-y divide-zinc-900/70">
            {filteredLogs.map((log, i) => (
              <LogLine key={`${i}-${log.timestamp}`} log={log} index={i} isHighlighted={highlightLine === String(i)} globalExpanded={globalExpanded} />
            ))}

            {/* Live indicator at end */}
            {isRunning && (
              <div className="flex items-center gap-2.5 px-5 py-3 text-sm text-zinc-300 font-sans">
                <div className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                Streaming logs… refreshing every 3s
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── BOTTOM STATUS BAR ── */}
      <div className="border-t border-zinc-800 bg-[#141417] shrink-0 px-5 py-2.5 flex items-center justify-between text-[13px] font-medium text-zinc-300">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-2 text-white font-semibold">
            {statusIcon} <span>{statusLabel}</span>
          </span>
          {deployment?.durationMs && (
            <span className="text-zinc-400">Duration: {(deployment.durationMs / 1000).toFixed(1)}s</span>
          )}
        </div>
        <div className="flex items-center gap-4">
          <span className="text-zinc-300">{filteredLogs.length} / {allLogs.length} lines shown</span>
          {isRunning && <span className="text-amber-300 flex items-center gap-1.5"><div className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" /> Live</span>}
        </div>
      </div>

      {/* Global Toast */}
      {toast && (
        <div 
          className={`fixed top-6 right-6 px-4 py-3 rounded-lg shadow-2xl flex items-center gap-3 text-[13px] font-medium transition-all animate-in slide-in-from-top-5 fade-in duration-200 ${toast.type === "success" ? "bg-black text-zinc-200 border border-zinc-800" : "bg-black text-red-200 border border-red-900/50"}`}
          style={{ zIndex: 999999 }}
        >
          {toast.type === "success" ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <AlertCircle className="h-4 w-4 text-red-500" />}
          {toast.message}
        </div>
      )}

      {/* Menus via Portal */}
      {isMounted && document.body && createPortal(
        <>
          {isStatusMenuOpen && statusMenuPosition && (
            <div 
              ref={statusMenuPanelRef}
              className="fixed w-[208px] bg-[#1a1a20] border border-zinc-700 rounded-xl shadow-2xl p-1.5 flex flex-col font-sans"
              style={{ top: statusMenuPosition.top, left: statusMenuPosition.left, zIndex: 99999 }}
            >
              {["error", "warning", "info", "success"].map(level => {
                const optColor = level === 'success' ? 'bg-[#55c786]' : level === 'error' ? 'bg-[#c34370]' : level === 'warning' ? 'bg-[#f5a623]' : 'bg-zinc-500';
                const optLabel = level === 'success' ? 'Ready' : level === 'error' ? 'Error' : level === 'warning' ? 'Warning' : 'Info';
                const isSelected = selectedLevels.has(level);
                return (
                  <button
                    key={level}
                    onClick={() => {
                      const next = new Set(selectedLevels);
                      if (next.has(level)) next.delete(level);
                      else next.add(level);
                      setSelectedLevels(next);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-[13px] cursor-pointer hover:bg-zinc-800/50 transition-colors ${isSelected ? 'text-white' : 'text-zinc-400'}`}
                  >
                    <div className={`h-3.5 w-3.5 rounded-[3px] border flex items-center justify-center shrink-0 ${isSelected ? 'bg-white border-white' : 'border-zinc-600'}`}>
                      {isSelected && <Check className="h-2.5 w-2.5 text-black" strokeWidth={3} />}
                    </div>
                    <div className={`h-2.5 w-2.5 rounded-full shrink-0 ${optColor}`}></div>
                    <span>{optLabel}</span>
                  </button>
                );
              })}
            </div>
          )}

          {isActionMenuOpen && actionMenuPosition && (
            <div 
              ref={actionMenuPanelRef}
              className="fixed w-[268px] bg-[#1a1a20] border border-zinc-700 rounded-xl shadow-2xl p-1.5 flex flex-col font-sans"
              style={{ top: actionMenuPosition.top, left: actionMenuPosition.left, zIndex: 99999 }}
            >
              <button
                onClick={() => {
                  handleCopy();
                  setIsActionMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md text-[13px] cursor-pointer hover:bg-zinc-800/50 transition-colors text-zinc-300"
              >
                <div className="flex items-center gap-3 whitespace-nowrap">
                  <Copy className="h-4 w-4 text-zinc-400 shrink-0" />
                  <span>Copy logs</span>
                </div>
                <div className="flex items-center gap-1 text-[11px] font-mono text-zinc-400 bg-zinc-800/50 px-1.5 py-0.5 rounded border border-zinc-700/50 shrink-0">
                  <span>^</span>
                  <span>⇧</span>
                  <span>C</span>
                </div>
              </button>

              <div className="h-px bg-zinc-800 my-1.5 mx-2" />
              
              <div className="px-3 py-1.5 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider whitespace-nowrap">
                Order by
              </div>

              <button
                onClick={() => {
                  setSortOrder("asc");
                  setIsActionMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md text-[13px] cursor-pointer hover:bg-zinc-800/50 transition-colors text-zinc-300"
              >
                <div className="flex items-center gap-3 whitespace-nowrap">
                  <ArrowUp className="h-4 w-4 text-zinc-400 shrink-0" />
                  <span>Ascending</span>
                </div>
                {sortOrder === "asc" && <Check className="h-4 w-4 text-zinc-300 shrink-0" />}
              </button>

              <button
                onClick={() => {
                  setSortOrder("desc");
                  setIsActionMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md text-[13px] cursor-pointer hover:bg-zinc-800/50 transition-colors text-zinc-300"
              >
                <div className="flex items-center gap-3 whitespace-nowrap">
                  <ArrowDown className="h-4 w-4 text-zinc-400 shrink-0" />
                  <span>Descending</span>
                </div>
                {sortOrder === "desc" && <Check className="h-4 w-4 text-zinc-300 shrink-0" />}
              </button>

              <div className="h-px bg-zinc-800 my-1.5 mx-2" />

              <button
                onClick={() => {
                  setGlobalExpanded(prev => !prev);
                  setIsActionMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md text-[13px] cursor-pointer hover:bg-zinc-800/50 transition-colors text-zinc-300"
              >
                <div className="flex items-center gap-3 whitespace-nowrap">
                  <AlignLeft className="h-4 w-4 text-zinc-400 shrink-0" />
                  <span>Display: <span className="font-semibold text-zinc-100">{globalExpanded ? "Collapse everything" : "Expand everything"}</span></span>
                </div>
                <ChevronRight className="h-4 w-4 text-zinc-500 shrink-0" />
              </button>

              {/* <div className="h-px bg-zinc-800 my-1.5 mx-2" /> */}

              {/* <button
                className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-[13px] cursor-pointer hover:bg-zinc-800/50 transition-colors text-zinc-300 whitespace-nowrap"
              >
                <Settings className="h-4 w-4 text-zinc-400 shrink-0" />
                <span>Theme Settings</span>
              </button> */}
            </div>
          )}
        </>,
        document.body
      )}
    </div>
  );
}
